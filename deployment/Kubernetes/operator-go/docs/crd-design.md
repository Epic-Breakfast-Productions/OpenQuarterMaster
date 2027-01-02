# CRD Design — OQM Kubernetes Operator

Status: draft v0.3 (2027-01-01) — §4.1 implemented in `operator-go` (`api/v1alpha1/quartermaster_types.go`, CRD `config/crd/bases/`). Schema matches the draft; implementation adds: single homogeneous `ComponentSpec` (enabled/replicas/resources) for all four core components, required `version` with semver pattern, CEL rule requiring `ingress.className`+`host` when ingress is enabled, enum on `status.components[].name` (core-api, core-base_station, core-characteristics, homepage), and kubectl print columns. Condition types (Available/Progressing/Degraded/Upgrading) are documented, not enum-constrained (metav1.Condition is upstream).
API group: `quartermaster.oqm.ebp.tech`, version `v1alpha1`.

## 1. Background: existing deployment surfaces

| Surface | What it runs | Notes |
|---|---|---|
| Compose (`deployment/Compose`) | mongo, postgres, keycloak, core-api, base_station | Local/non-prod; direct ports, no TLS |
| Single Host (`deployment/Single Host`) | Full kiosk appliance: Station Captain + infra (mongo, postgres, keycloak + `oqm-realm.json`/`kc-realm-manager.py`, kafka-red-panda, traefik, homepage, otel metrics) + snapshot/restore utilities | Recommended production method today |
| Kubernetes (current) | ~~Helm chart `oqm-core` + ArgoCD `standard/` manifests~~ — **removed** (deployed `oqm-core-depot`, a dead project); OpenShift/Istio flavor YAMLs remain in `yaml/` | Core-only, no lifecycle management; superseded by `operator-go` (see §8) |
| Java operator (`deployment/Kubernetes/operator`) | ~~Quarkus/operator-sdk skeleton~~ | **Removed** — superseded by `operator-go` |

Architecture (per `software/README.md`): Core API <-> MongoDB, Kafka, Keycloak;
Base Station -> Core API; plugins -> Core API + Kafka + Keycloak. Keycloak is
the auth backbone for every component.

**Baseline component set** (decided): `oqm-core-api`, `oqm-core-base_station`,
`oqm-core-characteristics` (system identification/navigation data service),
optionally `homepage` (gethomepage.dev splash/nav page). `oqm-core-depot` is
dead and excluded. Hardware drivers are dead and out of scope.

## 2. Operator's niche

The operator is the **Kubernetes analogue of Station Captain**: it owns
*runtime lifecycle* — install, upgrade, reconfigure, health — not one-time
provisioning (Helm/ArgoCD already cover that). Concretely:

1. A single CR describes one OQM deployment; the operator reconciles the whole stack.
2. Version changes to the CR drive rolling upgrades of core components.
3. Plugins get independent lifecycles and config, attached to an instance.
4. Stateful infrastructure is *referenced*, never owned.

## 3. Design principles

1. **Aggregate-first** — one `QuarterMaster` CR per deployment; components are owned children, not user-managed objects.
2. **Namespace-scoped instances** (decided) — one namespace per OQM instance. Target use case is **many instances on one cluster**; namespace isolation gives clean teardown, per-instance RBAC, and independent upgrade trains.
3. **Externalize state** (decided) — MongoDB/Keycloak/Kafka are referenced via connection Secrets; the operator never owns data-plane objects. How an instance's infra is provisioned (dedicated database, shared database, or a DB operator like MongoDBCommunity) is the cluster owner's choice. A future "managed mode" (operator generating `MongoDBCommunity`/Strimzi CRs) could be added without CRD changes.
4. **Plugins first-class** — the extension surface of the product; separate CRD for independent RBAC/lifecycle.
5. **Kafka optional** (decided) — only plugins that need the message bus require it; core components run without Kafka. v1 focus is the core baseline.
6. **Lifecycle over install** — `spec.version` is the desired state; `status` reports observed reality with standard conditions.
7. Webhook defaulting/validation added at `v1beta1`; `v1alpha1` stays schema-only.

## 4. CRD catalog

### Phase 1 (`v1alpha1`)

#### 4.1 `QuarterMaster` — the aggregate instance (namespace-scoped)

```yaml
apiVersion: quartermaster.oqm.ebp.tech/v1alpha1
kind: QuarterMaster
metadata:
  name: my-oqm
  namespace: oqm-a            # one namespace = one instance; many per cluster
spec:
  version: "1.1.4"                    # desired stack version; drives upgrades
  imageRegistry: docker.io/ebprod     # default registry for oqm-* images
  imagePullSecrets: []
  core:
    api:            { enabled: true, replicas: 1, resources: {} }
    baseStation:    { enabled: true, replicas: 1, resources: {} }
    characteristics: { enabled: true, replicas: 1 }
    homepage:       { enabled: false }   # optional splash/nav page
  dependencies:                       # external references; operator never owns these
    mongo:    { connectionSecretRef: { name: oqm-mongo-creds } }
    keycloak: { baseUrl: "https://keycloak.example.com", clientId: oqm,
                realmSecretRef: { name: oqm-keycloak-realm } }
    kafka:    { enabled: false, bootstrapSecretRef: { name: oqm-kafka-creds } }
  ingress:
    enabled: true
    className: traefik                # Ingress path in v1alpha1; Gateway API later
    host: oqm.example.com
    tlsSecretRef: { name: oqm-tls }
  plugins:
    - { name: storagotchi, enabled: true }
status:
  conditions: []                      # Available, Progressing, Degraded, Upgrading
  observedVersion: "1.1.4"
  components:
    - { name: core-api, ready: "1/1", image: "docker.io/ebprod/oqm-core-api:1.1.4" }
```

Reconciles: per-component Deployment/Service/ConfigMap, Ingress, optional
NetworkPolicy, ServiceAccounts. Owned-resource labels:
`app.kubernetes.io/managed-by: oqm-operator`, `app.kubernetes.io/part-of: <cr>`,
`app.kubernetes.io/name: <component>`.

Multi-instance notes: instances in different namespaces may share infra
(e.g. one Keycloak, separate mongo databases) or each run dedicated infra —
the CR only carries references, so both work. Cross-namespace references are
rejected (namespaced `SecretRef`s only) to keep isolation airtight.

#### 4.2 `OQMPlugin` — plugin lifecycle

```yaml
apiVersion: quartermaster.oqm.ebp.tech/v1alpha1
kind: OQMPlugin
metadata:
  name: storagotchi
  namespace: oqm-a
spec:
  instanceRef: { name: my-oqm }       # QuarterMaster to attach to (same namespace)
  plugin: storagotchi                 # catalog id
  version: "1.0.0"
  image: ""                           # optional full-image override
  config: { raw: null }               # plugin-specific; webhook-validated later
status:
  conditions: []
  attached: true
  observedVersion: "1.0.0"
```

`QuarterMaster.spec.plugins[]` is the declarative list; the operator creates/adopts
the corresponding `OQMPlugin` CRs (or reconciles them inline) so both styles work.

### Phase 2 (`v1alpha2`+)

| CRD | Purpose | Mirrors |
|---|---|---|
| `OQMSnapshot` | On-demand/scheduled backups (mongo + postgres dumps, retention); status: lastSnapshot, nextRun | Single Host snapshot-restore utilities |
| `OQMKeycloakRealm` | Provision/update OQM realm + clients from a realm spec or ConfigMap | `oqm-realm.json` + `kc-realm-manager.py` |

### Explicitly excluded

- **Driver CRDs** — hardware drivers are dead (`software/drivers/README.md`).
- **Database/infra CRDs** — MongoDB, Keycloak, Kafka have established operators; reference them, don't replace them.
- **`oqm-core-depot`** — dead project.

## 5. Mapping: existing artifacts -> operator capability

| Existing artifact | Operator capability |
|---|---|
| `compose.yaml` service set | `spec.core.*` + `spec.dependencies.*` references |
| Station Captain (single-host lifecycle) | The operator's overall role (k8s analogue) |
| ~~Helm chart `oqm-core` / ArgoCD `standard/`~~ | Removed (deployed dead `oqm-core-depot`); the `oqm-operator` chart installs the operator + QuarterMaster CR instead |
| OpenShift routes / service-mesh YAMLs | `spec.ingress` abstraction (Ingress now; Gateway API later) |
| `oqm-realm.json` + `kc-realm-manager.py` | `OQMKeycloakRealm` (phase 2) |
| snapshot-restore utilities | `OQMSnapshot` (phase 2) |
| Quarkus operator skeleton | Removed — replaced by `operator-go` |

## 6. Upgrade flow

1. User sets `spec.version`.
2. Operator verifies target images exist, sets `Upgrading` condition, rolls core components one at a time (RollingUpdate strategy).
3. On success: `observedVersion` updated, conditions healthy. On failure: `Degraded` with reason; rollback = revert `spec.version`.
4. Plugins upgrade independently via their own `version` field.

## 7. Plugin catalog proposal (open — no registry exists today)

No machine-readable plugin catalog exists. Proposal to converge on:

1. **Per-plugin metadata file** — each plugin ships `oqm-plugin.yaml` at its repo root:

```yaml
id: storagotchi                  # stable catalog id (DNS-1123)
displayName: Storagotchi
image: docker.io/ebprod/oqm-plugin-storagotchi
latest: "1.2.0"
requires:
  kafka: false                   # needs the message bus?
  keycloakClient: true          # needs a dedicated OIDC client?
  coreApi: ">=1.1.0"            # min core version
configSchema: config/schema.json   # optional JSON Schema for webhook validation
```

2. **Central catalog** — a generated index (e.g. `catalog.yaml` in this repo or a
   GitHub Pages/release artifact) aggregating all plugin metadata files, so the
   operator can resolve `spec.plugin: <id>` -> image/version/requirements and the
   `OQMPlugin` webhook can validate `config` against each plugin's schema.
3. **Distribution** — catalog lives with the source (this monorepo) for official
   plugins; third-party plugins point at their own metadata URL.

Until this exists, `OQMPlugin` accepts explicit `image` + `version` and treats
`config` as opaque.

## 8. Decisions log & remaining open items

**Decided (2026-12-15):**
- `oqm-core-depot` is dead; baseline = core-api + base_station + characteristics (+ optional homepage).
- Instances are namespace-scoped; target use case is many instances per cluster.
- Infra is reference-only in v1 (see §3.3); managed mode is a possible later addition.
- Kafka is optional, driven by plugin needs; v1 focuses on core.
- Quarkus operator skeleton removed in favor of `operator-go`.

**Decided (2027-01-01):**
- Dead k8s artifacts **removed**: the Helm `oqm-core` chart and the ArgoCD
  `standard/` depot manifests are deleted (they deployed dead `oqm-core-depot`).
  Repurposing the chart to install the operator was rejected — the separate
  `oqm-operator` chart already covers operator + QuarterMaster CRD + RBAC, so
  a repurposed `oqm-core` would duplicate it. Indexes updated in
  `helm/README.md` and `../../docs/argocd`.

**Remaining open items:**
1. Plugin catalog shape (§7) — proposal above; needs maintainer sign-off and per-plugin metadata adoption.
2. Gateway API vs Ingress for the ingress abstraction beyond v1alpha1.
3. Whether `homepage` config is generated by the operator from the instance's component list (it's a nav page — likely yes, and it doubles as instance discovery).
