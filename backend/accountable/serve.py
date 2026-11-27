"""The accountable-serve command: runs the API on this computer only."""

import uvicorn

from .main import app
from .settings import api_port


def main() -> None:
    # No auto-reload: its extra child process isn't always stopped on Windows.
    uvicorn.run(app, host="127.0.0.1", port=api_port())


if __name__ == "__main__":
    main()
