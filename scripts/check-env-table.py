#!/usr/bin/env python3
"""Fail if a variable set for `web` or `api` in a compose file has no row in the AGENTS.md environment table."""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
COMPOSE_FILES = ["infra/compose.dev.yaml", "infra/compose.prod.yaml"]
SERVICES = {"web", "api"}


def compose_variables(text: str) -> set[str]:
    """Names under `environment:` of the web and api services (2-space indented compose layout)."""
    names: set[str] = set()
    service = None
    in_environment = False
    for line in text.splitlines():
        service_match = re.match(r"^  (\w[\w-]*):\s*$", line)
        if service_match:
            service, in_environment = service_match.group(1), False
        elif re.match(r"^    environment:\s*$", line):
            in_environment = service in SERVICES
        elif re.match(r"^    \S", line):
            in_environment = False
        elif in_environment:
            variable = re.match(r"^      ([A-Za-z_][A-Za-z0-9_]*):", line)
            if variable:
                names.add(variable.group(1))
    return names


def documented_variables(text: str) -> set[str]:
    """Backticked names in the first column of the `## Environment variables` section."""
    section = re.search(r"^## Environment variables\n(.*?)(?=^## )", text, re.S | re.M)
    if not section:
        sys.exit("AGENTS.md has no '## Environment variables' section")
    names: set[str] = set()
    for row in re.findall(r"^\|([^|]*)\|", section.group(1), re.M):
        names.update(re.findall(r"`([A-Z][A-Z0-9_]*)`", row))
    return names


def main() -> int:
    documented = documented_variables((ROOT / "AGENTS.md").read_text())
    failed = False
    for compose_file in COMPOSE_FILES:
        missing = compose_variables((ROOT / compose_file).read_text()) - documented
        for name in sorted(missing):
            print(f"{compose_file}: {name} is not in the AGENTS.md environment variable table")
            failed = True
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
