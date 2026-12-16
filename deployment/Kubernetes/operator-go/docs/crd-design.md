# CRD Design — OQM Kubernetes Operator

Status: draft v0.1 (2026-12-15). Scope: `deployment/Kubernetes/operator-go`.
API group: `quartermaster.oqm.ebp.tech`, version `v1alpha1`.

## 1. Background: existing deployment surfaces

| Surface | What it runs | Notes |
|---|---|---|
| Compose (`deployment/Compose`) | mongo, postgres, keycloak, core-api, base_station | Local/non-prod; direct ports, no TLS, no config management |
| Single Host (`deployment/Single Host`) | Full kiosk appliance: Station Captain + infra (mongo, postgres, keycloak + `oqm-realm.json`/`kc-realm-manager.py`, kafka-red-panda, traefik, homepage, otel metrics) + snapshot/restore utilities | Recommended production method today |
| Kubernetes (current) | Helm chart `oqm-core` (core-depot Deployment/Service + MongoDBCommunity CR reference), ArgoCD `standard/` manifests (core-depot), OpenShift flavor (bitnami mongo, routes, secrets), Istio service-mesh manifests | Core-only so far; no lifecycle management |
| Java operator (`deployment/Kubernetes/operator`) | Quarkus/operator-sdk skeleton | No CRDs or sources defined yet |

Architecture (per `software/README.md`): Core API <-> MongoDB, Kafka, Keycloak;
Base Station -> Core API; plugins -> Core API + Kafka + Keycloak. Keycloak is
the auth backbone for every component. Images: `docker.io/ebprod/oqm-core-api`,
`oqm-core-base_station`, `oqm-core-depot` (k8s manifests), plugins as
`oqm-plugin-*`. Hardware drivers are marked DEAD in `software/drivers` and are
out of scope.

## 2. Operator's niche

The operator is the **Kubernetes analogue of Station Captain**: it owns
*runtime lifecycle* — install, upgrade, reconfigure, health — not one-time
provisioning (Helm/ArgoCD already cover that). Concretely:

1. A single CR describes one OQM deployment; the operator reconciles the whole stack.
2. Version changes to the CR drive rolling upgrades of core components.
3. Plugins get independent lifecycles and config, attached to an instance.
4. Stateful infrastructure is *referenced*, never owned (no reinventing DB operators).

## 3. Design principles

1. **Aggregate-first** — one `QuarterMaster` CR per deployment; components are owned children, not user-managed objects.
2. **Externalize state** — MongoDB/Keycloak/Kafka are referenced via connection Secrets or existing operators (the Helm chart already references `MongoDBCommunity`); the operator never owns data-plane objects.
3. **Plugins first-class** — the extension surface of the product; separate CRD for independent RBAC/lifecycle.
4. **Namespace-scoped instances** — one namespace per OQM instance; clean teardown and multi-tenancy. (Open question Q2.)
5. **Lifecycle over install** — `spec.version` is the desired state; `status` reports observed reality with standard conditions.
6. Webhook defaulting/validation added at `v1beta1`; `v1alpha1` stays schema-only.

## 4. CRD catalog

### Phase 1 (`v1alpha1`)

#### 4.1 `QuarterMaster` — the aggregate instance

```yaml
apiVersion: quartermaster.oqm.ebp.tech/v1alpha1
kind: QuarterMaster
metadata:
  name: my-oqm
  namespace: oqm
spec:
  version: "1.1.4"                    # desired stack version; drives upgrades
  imageRegistry: docker.io/ebprod     # default registry for oqm-* images
  imagePullSecrets: []
  core:
    api:        { enabled: true, replicas: 1, resources: {} }
    baseStation: { enabled: true, replicas: 1, resources: {} }
  dependencies:                       # external references; operator never owns these
    mongo:    { connectionSecretRef: { name: oqm-mongo-creds } }
    keycloak: { baseUrl: "https://keycloak.example.com", clientId: oqm,
                realmSecretRef: { name: oqm-keycloak-realm } }
    kafka:    { enabled: true, bootstrapSecretRef: { name: oqm-kafka-creds } }
  ingress:
    enabled: true
    className: traefik                # Ingress path in v1alpha1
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

#### 4.2 `OQMPlugin` — plugin lifecycle

```yaml
apiVersion: quartermaster.oqm.ebp.tech/v1alpha1
kind: OQMPlugin
metadata:
  name: storagotchi
  namespace: oqm
spec:
  instanceRef: { name: my-oqm }       # QuarterMaster to attach to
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
- **Database/infra CRDs** — MongoDB, Keycloak, Kafka have established operators
  (MongoDBCommunity, etc.); reference them, don't replace them.

## 5. Mapping: existing artifacts -> operator capability

| Existing artifact | Operator capability |
|---|---|
| `compose.yaml` service set | `spec.core.*` + `spec.dependencies.*` references |
| Station Captain (single-host lifecycle) | The operator's overall role (k8s analogue) |
| Helm chart `oqm-core` | Superseded by operator-generated manifests for operator-managed installs; chart stays for pure-Helm users |
| ArgoCD `standard/` manifests | Complementary: GitOps can deploy the operator + its CRs |
| OpenShift routes / service-mesh YAMLs | `spec.ingress` abstraction (Ingress now; Gateway API later) |
| `oqm-realm.json` + `kc-realm-manager.py` | `OQMKeycloakRealm` (phase 2) |
| snapshot-restore utilities | `OQMSnapshot` (phase 2) |
| Quarkus operator skeleton | To be retired in favor of `operator-go` (open question Q6) |

## 6. Upgrade flow

1. User sets `spec.version`.
2. Operator verifies target images exist, sets `Upgrading` condition, rolls core components one at a time (RollingUpdate strategy).
3. On success: `observedVersion` updated, conditions healthy. On failure: `Degraded` with reason; rollback = revert `spec.version`.
4. Plugins upgrade independently via their own `version` field.

## 7. Open questions

1. **`oqm-core-depot` vs `oqm-core-api` + `oqm-core-base_station`** — k8s manifests deploy `oqm-core-depot`; compose runs core-api and base_station as separate services. Which is the canonical k8s image set? Determines whether `core.api`/`core.baseStation` are one Deployment or two.
2. **Namespace-scoped vs cluster-scoped** `QuarterMaster` (draft assumes namespace-scoped).
3. **Managed vs external infra** — should the operator optionally provision mongo/keycloak/kafka (via their operators) for simple installs, or strictly reference existing ones?
4. **Kafka required or optional?** Core writes plugin messages to Kafka; decide if the stack runs without it.
5. **Plugin catalog** — is there a machine-readable registry (image + config schema per plugin)? Needed for `OQMPlugin` validation and any future UI.
6. **Java operator skeleton** — retire in favor of `operator-go`?
7. **Shared infra across instances** — DB-per-instance vs namespace-per-instance on shared infra.
