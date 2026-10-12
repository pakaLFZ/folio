"""folio_hook: write a folio plot hook as plotting code only.

    from folio_hook import run, save_figure, warn

    def draw(request):
        fig = plt.figure()
        ...
        if not data:
            warn("no data for that run", field="runs")
        save_figure(fig, request)

    if __name__ == "__main__":
        run(draw)

The same ``draw`` function serves both modes: ``"mode": "spawn"`` runs the
script once per figure, ``"mode": "warm"`` keeps a worker that imports it once.
"""
from .api import HookFailure, fail, read_request, run, save_figure, warn
from .request import Request, parse_request

__all__ = ["HookFailure", "Request", "fail", "parse_request", "read_request", "run", "save_figure", "warn"]
