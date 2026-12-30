"""A cap on how many try-ons one account can start in a day.

Every try-on is billed — several cents on fal — and `/try-on` is open to anyone
who can sign up. Signing in stops strangers; it does not stop one account, or
one stuck retry loop in the app, from running the balance down. This does.

**What counts.** A try-on counts from the moment it is about to be sent to the
model, and not before. A request refused for a missing key, an impossible
outfit or an unreadable image never reaches the model and costs nothing, so it
does not use up anyone's allowance. A generation that was sent and then failed
does count: a timeout does not cancel the job on fal, which carries on and is
billed whether or not we are still listening.

**Using the last one starts a day's wait.** Try-ons are counted over the last 24
hours, not the calendar day. Once an account has used its whole allowance it
waits 24 hours from the last of them and then has all of them back, so "come back
tomorrow" is the whole rule and the message can say exactly how long is left.

**Where it is kept.** In a small file beside the service, because the service
restarts often (uvicorn's reloader kills it whenever a source file changes) and
a counter held only in memory would give everyone a fresh allowance each time.
It holds account ids and times and nothing else, and it is not committed. It
assumes a single service process, which is how this project runs. A hosted,
multi-process service would want the count in the database instead.

`TRYON_LIMIT_PER_DAY` sets the limit (default 5, so the worst case is about
$0.75 an account a day). Raise it for a day of demos or testing, or set it to 0
to switch the limit off.
"""

import json
import logging
import math
import os
import tempfile
import threading
import time
from pathlib import Path
from typing import Callable, Optional

logger = logging.getLogger(__name__)

DEFAULT_LIMIT = 5
WINDOW_SECONDS = 24 * 60 * 60
DEFAULT_PATH = Path(__file__).with_name(".tryon-usage.json")


class TryOnLimitReached(Exception):
    """This account has used its allowance. `retry_after` is seconds until it has it back."""

    def __init__(self, message: str, retry_after: int) -> None:
        super().__init__(message)
        self.retry_after = retry_after


def _wait_phrase(seconds: int) -> str:
    """"1 hour 5 minutes", for a message a person will read."""
    minutes = max(1, -(-seconds // 60))  # round up: never promise a minute early
    hours, minutes = divmod(minutes, 60)
    parts = []
    if hours:
        parts.append(f"{hours} hour{'s' if hours != 1 else ''}")
    if minutes:
        parts.append(f"{minutes} minute{'s' if minutes != 1 else ''}")
    return " ".join(parts)


class UsageLimiter:
    def __init__(
        self,
        path: Path,
        limit: int,
        window_seconds: int = WINDOW_SECONDS,
        clock: Callable[[], float] = time.time,
    ) -> None:
        self._path = Path(path)
        self._limit = limit
        self._window = window_seconds
        self._clock = clock
        self._lock = threading.Lock()
        self._uses: Optional[dict[str, list[float]]] = None

    @property
    def limit(self) -> int:
        return self._limit

    def _load(self) -> dict[str, list[float]]:
        """Read the file once; a missing or damaged one is an empty record, not a crash."""
        if self._uses is not None:
            return self._uses

        uses: dict[str, list[float]] = {}
        try:
            raw = json.loads(self._path.read_text(encoding="utf-8"))
            for user_id, stamps in raw.items():
                uses[str(user_id)] = [float(stamp) for stamp in stamps]
        except FileNotFoundError:
            pass
        except (OSError, ValueError, TypeError, AttributeError):
            # Starting empty can only be generous, and a service that refuses to
            # take a try-on because its own bookkeeping file is damaged is worse.
            logger.warning("Could not read %s; starting the try-on count again.", self._path)
            uses = {}

        self._uses = uses
        return uses

    def _save(self, uses: dict[str, list[float]]) -> None:
        """Write to a temporary file and swap it in, so a crash cannot leave half a file."""
        try:
            descriptor, temporary = tempfile.mkstemp(dir=self._path.parent, prefix=".tryon-usage-", suffix=".tmp")
            try:
                with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
                    json.dump(uses, handle)
                os.replace(temporary, self._path)
            except BaseException:
                Path(temporary).unlink(missing_ok=True)
                raise
        except OSError as err:
            # The count still holds in memory for this run. Failing the user's
            # try-on over a disk problem would be the wrong trade.
            logger.warning("Could not save the try-on count to %s: %s", self._path, err)

    def _prune(self, now: float) -> dict[str, list[float]]:
        """Drop what is over a day old, for everyone, so the file does not grow for ever."""
        uses = self._load()
        cutoff = now - self._window
        # A used-up allowance is kept whole until a day after its last try-on,
        # or the oldest would free up on its own.
        for key in list(uses):
            if len(uses[key]) < self._limit or uses[key][-1] <= cutoff:
                uses[key] = [stamp for stamp in uses[key] if stamp > cutoff]
            if not uses[key]:
                del uses[key]
        return uses

    def _until_free(self, recent: list[float], now: float) -> int:
        """Seconds this account still has to wait, or 0 when it can try on."""
        if len(recent) < self._limit:
            return 0
        return max(1, math.ceil(recent[-1] + self._window - now))

    def wait(self, user_id: str) -> int:
        """How long until this account can try on again, without using one up."""
        if self._limit <= 0:
            return 0

        with self._lock:
            now = self._clock()
            return self._until_free(self._prune(now).get(user_id, []), now)

    def claim(self, user_id: str) -> None:
        """Use one of this account's try-ons, or raise `TryOnLimitReached`."""
        if self._limit <= 0:
            return

        with self._lock:
            now = self._clock()
            uses = self._prune(now)
            recent = uses.get(user_id, [])
            retry_after = self._until_free(recent, now)
            if retry_after:
                raise TryOnLimitReached(
                    f"You have used all {self._limit} of your try-ons. "
                    f"You can generate more in {_wait_phrase(retry_after)}.",
                    retry_after,
                )

            uses[user_id] = [*recent, now]
            self._save(uses)


_limiter: Optional[UsageLimiter] = None


def _limit_from_environment() -> int:
    raw = os.environ.get("TRYON_LIMIT_PER_DAY", "").strip()
    if not raw:
        return DEFAULT_LIMIT
    try:
        return int(raw)
    except ValueError:
        logger.warning("TRYON_LIMIT_PER_DAY=%r is not a whole number; using %d.", raw, DEFAULT_LIMIT)
        return DEFAULT_LIMIT


def try_on_limiter() -> UsageLimiter:
    """The service's one limiter, built on first use like every other setting here."""
    global _limiter
    if _limiter is None:
        path = os.environ.get("TRYON_USAGE_FILE", "").strip()
        _limiter = UsageLimiter(Path(path) if path else DEFAULT_PATH, _limit_from_environment())
    return _limiter


def reset() -> None:
    """Forget the limiter, so the next use reads the environment again. For tests."""
    global _limiter
    _limiter = None
