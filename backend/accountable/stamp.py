"""The time and the person behind a change, which every write takes (spec 3.14)."""

from dataclasses import dataclass
from datetime import datetime
from typing import Any


@dataclass(frozen=True)
class Stamp:
    now: datetime
    by: str  # the id of the person in `users`

    def added(self) -> dict[str, Any]:
        """The columns a new record gets: added and last changed, now, by this person."""
        return {"created_at": self.now, "updated_at": self.now, "created_by": self.by, "updated_by": self.by}

    def changed(self) -> dict[str, Any]:
        """The columns a change sets: last changed, now, by this person."""
        return {"updated_at": self.now, "updated_by": self.by}
