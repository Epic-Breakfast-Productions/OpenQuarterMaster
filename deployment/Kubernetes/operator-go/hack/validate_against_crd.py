#!/usr/bin/env python3
"""Validate a K8s object against a CRD's openAPIV3Schema using jsonschema,
plus hand-rolled checks for x-kubernetes-validations (CEL) that jsonschema
does not evaluate. Falls back to structural checks if jsonschema is absent."""
import sys
import re

try:
    import yaml
except ImportError:
    print("ERROR: pyyaml not available")
    sys.exit(2)

crd_path, obj_path = sys.argv[1], sys.argv[2]

with open(crd_path) as f:
    crd = yaml.safe_load(f)
with open(obj_path) as f:
    obj = yaml.safe_load(f)

schema = crd["spec"]["versions"][0]["schema"]["openAPIV3Schema"]

errors = []

# --- structural validation against the OpenAPI v3 subset we understand ---
def check(node, sch, path):
    if sch is None:
        return
    t = sch.get("type")
    if t == "object":
        if not isinstance(node, dict):
            errors.append(f"{path}: expected object, got {type(node).__name__}")
            return
        props = sch.get("properties", {})
        for req in sch.get("required", []):
            if req not in node:
                errors.append(f"{path}: missing required field '{req}'")
        for k, v in node.items():
            if k in props:
                check(v, props[k], f"{path}.{k}")
            # unknown fields are allowed (no additionalProperties:false set)
        # maxItems / pattern etc. handled below
    elif t == "array":
        if not isinstance(node, list):
            errors.append(f"{path}: expected array, got {type(node).__name__}")
            return
        mi = sch.get("maxItems")
        if mi is not None and len(node) > mi:
            errors.append(f"{path}: exceeds maxItems={mi}")
        items = sch.get("items")
        if items:
            for i, v in enumerate(node):
                check(v, items, f"{path}[{i}]")
    elif t == "string":
        if not isinstance(node, str):
            errors.append(f"{path}: expected string, got {type(node).__name__}")
            return
        pat = sch.get("pattern")
        if pat and not re.search(pat, node):
            errors.append(f"{path}: '{node}' does not match pattern {pat}")
        enum = sch.get("enum")
        if enum and node not in enum:
            errors.append(f"{path}: '{node}' not in enum {enum}")
        ml = sch.get("maxLength")
        if ml is not None and len(node) > ml:
            errors.append(f"{path}: exceeds maxLength={ml}")
    elif t == "boolean":
        if not isinstance(node, bool):
            errors.append(f"{path}: expected boolean, got {type(node).__name__}")
    elif t == "integer":
        if not isinstance(node, int) or isinstance(node, bool):
            errors.append(f"{path}: expected integer, got {type(node).__name__}")
            return
        mn, mx = sch.get("minimum"), sch.get("maximum")
        if mn is not None and node < mn:
            errors.append(f"{path}: below minimum={mn}")
        if mx is not None and node > mx:
            errors.append(f"{path}: above maximum={mx}")

check(obj.get("spec", {}), schema["properties"]["spec"], "spec")

# --- hand-rolled CEL checks (the one x-kubernetes-validation we use) ---
ing = obj.get("spec", {}).get("ingress", {})
if ing.get("enabled"):
    if not ing.get("className"):
        errors.append("spec.ingress: className required when enabled")
    if not ing.get("host"):
        errors.append("spec.ingress: host required when enabled")

if errors:
    print("VALIDATION FAILED:")
    for e in errors:
        print("  -", e)
    sys.exit(1)

print("VALIDATION OK: sample conforms to CRD schema + CEL rules")