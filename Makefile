# Trip Organizer: one entry point for development, images and Kubernetes
# (docs/deployment.md). `make` lists the targets.

SHELL := /bin/bash
.DEFAULT_GOAL := help

# --- Kubernetes ---
CHART        := infra/helm/trip-organizer
RELEASE      ?= trip-organizer
NAMESPACE    ?= trip-organizer
VALUES       ?= $(CHART)/values-local.yaml
KUBE_CONTEXT ?= $(shell kubectl config current-context 2>/dev/null)
# Contexts `k8s-up` uses without asking: laptop clusters. Anything else needs CONFIRM=<context>.
LOCAL_CONTEXTS := docker-desktop kind-% k3d-% minikube orbstack rancher-desktop

# --- Images ---
REGISTRY ?=
TAG      ?= local
PREFIX   := $(if $(REGISTRY),$(REGISTRY)/,)
SERVER_IMAGE := $(PREFIX)trip-organizer-server:$(TAG)
WEB_IMAGE    := $(PREFIX)trip-organizer-web:$(TAG)
# Public settings are inlined into the web bundle at build time (one web image per environment).
WEB_PARSE_URL     ?= http://127.0.0.1:1338/parse
WEB_LIVEQUERY_URL ?= ws://127.0.0.1:1338/parse
WEB_FILES_ORIGIN  ?= http://127.0.0.1:8334
WEB_MAP_TILES_URL ?=

.PHONY: help
help: ## Show this list
	@awk 'BEGIN {FS = ":.*##"; printf "\nUsage: make <target> [VAR=value]\n"} \
	  /^## / {printf "\n\033[1m%s\033[0m\n", substr($$0, 4)} \
	  /^[a-zA-Z0-9_-]+:.*##/ {printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

## Development
.PHONY: install dev infra-up infra-down seed check
install: ## Install dependencies (npm ci)
	npm ci

dev: ## Run Parse Server, the worker and the web app (needs infra-up)
	npm run dev

infra-up: ## Start MongoDB, MinIO, Mailpit, Keycloak in Docker
	npm run infra:up

infra-down: ## Stop the local Docker services
	npm run infra:down

seed: ## Create a demo trip
	npm run seed

check: ## Lint, format check and typecheck (tests: run the ones for what you changed)
	npm run lint
	npm run format:check
	npm run typecheck

## Images
.PHONY: images server-image web-image push
images: server-image web-image ## Build both images

server-image: ## Build the Parse Server + worker image (ffmpeg included)
	docker build -f apps/server/Dockerfile -t $(SERVER_IMAGE) .

web-image: ## Build the web image for WEB_PARSE_URL, WEB_LIVEQUERY_URL, WEB_FILES_ORIGIN
	docker build -f apps/web/Dockerfile -t $(WEB_IMAGE) \
	  --build-arg NEXT_PUBLIC_PARSE_SERVER_URL=$(WEB_PARSE_URL) \
	  --build-arg NEXT_PUBLIC_PARSE_LIVEQUERY_URL=$(WEB_LIVEQUERY_URL) \
	  --build-arg NEXT_PUBLIC_FILES_ORIGIN=$(WEB_FILES_ORIGIN) \
	  --build-arg NEXT_PUBLIC_MAP_TILES_URL=$(WEB_MAP_TILES_URL) \
	  .

push: ## Push both images to REGISTRY (TAG=<version>)
	@test -n "$(REGISTRY)" || { echo "Set REGISTRY, e.g. make push REGISTRY=ghcr.io/org TAG=0.1.0"; exit 1; }
	docker push $(SERVER_IMAGE)
	docker push $(WEB_IMAGE)

## Helm chart
.PHONY: helm-lint helm-template
helm-lint: ## Lint the chart with the local and production example values
	helm lint $(CHART) -f $(CHART)/values-local.yaml
	helm lint $(CHART) -f $(CHART)/values-production.example.yaml
	helm template $(RELEASE) $(CHART) -f $(CHART)/values-production.example.yaml > /dev/null

helm-template: ## Print the manifests for VALUES
	helm template $(RELEASE) $(CHART) -n $(NAMESPACE) -f $(VALUES) \
	  --set image.tag=$(TAG) $(if $(REGISTRY),--set image.registry=$(REGISTRY),)

## Kubernetes
.PHONY: k8s-load k8s-up k8s-status k8s-forward k8s-logs k8s-down k8s-purge
k8s-load: ## Copy the locally built images into a laptop cluster (Docker Desktop, kind, k3d)
	infra/scripts/load-images.sh $(SERVER_IMAGE) $(WEB_IMAGE)

k8s-up: helm-lint ## Install or upgrade the release in NAMESPACE with VALUES
	@ctx="$(KUBE_CONTEXT)"; local=no; \
	for pattern in $(LOCAL_CONTEXTS); do case "$$ctx" in $${pattern/\%/*}) local=yes;; esac; done; \
	if [ "$$local" != yes ] && [ "$(CONFIRM)" != "$$ctx" ]; then \
	  echo "Context '$$ctx' is not a laptop cluster. Re-run with CONFIRM=$$ctx to deploy there."; exit 1; fi
	helm upgrade --install $(RELEASE) $(CHART) -n $(NAMESPACE) --create-namespace \
	  -f $(VALUES) --set image.tag=$(TAG) $(if $(REGISTRY),--set image.registry=$(REGISTRY),) \
	  --wait --timeout 10m

k8s-status: ## Pods, services and volumes of the release
	kubectl -n $(NAMESPACE) get pods,svc,pvc -l app.kubernetes.io/instance=$(RELEASE)

k8s-forward: ## Open the local cluster's web (3100), API (1338), media (8334) and Mailpit (8026)
	@echo "Web http://127.0.0.1:3100  API http://127.0.0.1:1338  Media http://127.0.0.1:8334  Mailpit http://127.0.0.1:8026"
	@trap 'kill 0' EXIT; \
	kubectl -n $(NAMESPACE) port-forward svc/$(RELEASE)-web 3100:3000 & \
	kubectl -n $(NAMESPACE) port-forward svc/$(RELEASE)-server 1338:1337 & \
	kubectl -n $(NAMESPACE) port-forward svc/$(RELEASE)-seaweedfs 8334:8333 & \
	kubectl -n $(NAMESPACE) port-forward svc/$(RELEASE)-mailpit 8026:8025 & \
	wait

k8s-logs: ## Follow one component's logs (COMPONENT=server|web|worker|media-worker|mongodb|seaweedfs)
	kubectl -n $(NAMESPACE) logs -f -l app.kubernetes.io/instance=$(RELEASE),app.kubernetes.io/component=$(or $(COMPONENT),server) --max-log-requests 6

k8s-down: ## Uninstall the release (volumes with data stay)
	helm uninstall $(RELEASE) -n $(NAMESPACE)

k8s-purge: ## Delete the namespace and every volume in it (asks first)
	@read -r -p "Delete namespace $(NAMESPACE) and all its data on $(KUBE_CONTEXT)? Type the namespace: " answer; \
	[ "$$answer" = "$(NAMESPACE)" ] && kubectl delete namespace $(NAMESPACE) || echo "Kept."
