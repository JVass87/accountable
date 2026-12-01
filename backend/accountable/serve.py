"""The accountable-serve command: the backend, and with --built the frontend too (spec 4.10).

On Render, which sets PORT, it listens on every network interface at that port. On this
computer it listens only on 127.0.0.1, so nobody else on the network can open it.
"""

import argparse

import uvicorn

from .db import app_engine
from .main import create_app
from .settings import api_port, render_port


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="accountable-serve", description="Run Accountable's backend.")
    parser.add_argument("--built", action="store_true", help="also serve the built frontend in frontend/dist")
    args = parser.parse_args(argv)

    port = render_port()
    host = "0.0.0.0" if port is not None else "127.0.0.1"
    app = create_app(app_engine(), built=args.built)
    # No auto-reload: its extra child process isn't always stopped on Windows.
    uvicorn.run(app, host=host, port=port if port is not None else api_port())


if __name__ == "__main__":
    main()
