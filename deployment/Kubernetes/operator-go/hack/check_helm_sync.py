#!/usr/bin/env python3
"""Assert the rendered helm CRD schemas equal the generated base CRD schemas,
ignoring the Helm-specific conditional annotation block."""
import subprocess, sys, yaml

CRDS = {
    "config/crd/bases/quartermaster.oqm.ebp.tech_quartermasters.yaml":
        ("templates/crds/quartermaster.yaml",
         "../helm/oqm-operator/templates/crds/quartermaster.yaml"),
    "config/crd/bases/quartermaster.oqm.ebp.tech_oqmplugins.yaml":
        ("templates/crds/oqmplugins.yaml",
         "../helm/oqm-operator/templates/crds/oqmplugins.yaml"),
}


def strip(d):
    d = dict(d)
    d.pop("metadata", None)
    return d


failed = False
for base_path, (template, raw_path) in CRDS.items():
    base = yaml.safe_load(open(base_path))

    # Render the helm template for just the CRD file.
    rendered_txt = subprocess.run(
        ["helm", "template", "oqm", "../helm/oqm-operator",
         "--show-only", template],
        capture_output=True, text=True, check=True).stdout
    rendered = yaml.safe_load(rendered_txt)

    if strip(base) != strip(rendered):
        print(f"MISMATCH ({base_path}): helm-rendered CRD schema differs "
              "from generated base CRD")
        # show first differing top-level key
        for k in set(list(base.keys()) + list(rendered.keys())):
            if k == "metadata":
                continue
            if base.get(k) != rendered.get(k):
                print("  differing key:", k)
        failed = True
        continue

    # Confirm the helm conditional block is present in the raw template text.
    raw = open(raw_path).read()
    assert "{{- if .Values.crds.keep }}" in raw, \
        f"helm conditional missing in {raw_path}"
    assert "helm.sh/resource-policy: keep" in raw, \
        f"resource-policy annotation missing in {raw_path}"

    print(f"OK: {template} == generated base CRD "
          "(modulo Helm annotation block)")

sys.exit(1 if failed else 0)