#!/usr/bin/env python3
"""Sync helm chart CRDs from the generated CRDs, preserving the Helm
conditional annotation block ({{- if .Values.crds.keep }})."""
import sys

CRDS = {
    "config/crd/bases/quartermaster.oqm.ebp.tech_quartermasters.yaml":
        "../helm/oqm-operator/templates/crds/quartermaster.yaml",
    "config/crd/bases/quartermaster.oqm.ebp.tech_oqmplugins.yaml":
        "../helm/oqm-operator/templates/crds/oqmplugins.yaml",
}

for src, dst in CRDS.items():
    with open(src) as f:
        lines = f.readlines()

    # The generated CRD starts with a leading '---' line. Find the
    # '  annotations:' line under metadata and inject the Helm conditional
    # right after it.
    out = []
    injected = False
    for line in lines:
        out.append(line)
        if not injected and line.rstrip("\n") == "  annotations:":
            out.append("    {{- if .Values.crds.keep }}\n")
            out.append("    helm.sh/resource-policy: keep\n")
            out.append("    {{- end }}\n")
            injected = True

    if not injected:
        sys.exit(f"ERROR: could not find '  annotations:' line in {src}")

    with open(dst, "w") as f:
        f.writelines(out)

    print(f"Wrote {dst} ({len(out)} lines); helm conditional injected={injected}")