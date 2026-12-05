#!/usr/bin/env bash
# Makes locally built images available to a laptop Kubernetes cluster
# (`make k8s-load`). kind and k3d have their own commands; Docker Desktop's
# cluster (kind inside the Docker Desktop VM, containerd) gets the image
# streamed into its containerd through a short-lived helper pod.
# Local clusters only: the helper pod is privileged.
set -euo pipefail

context=$(kubectl config current-context)
images=("$@")
[ ${#images[@]} -gt 0 ] || { echo "usage: $0 image[:tag]..."; exit 1; }

case "$context" in
  kind-*)
    for image in "${images[@]}"; do kind load docker-image "$image" --name "${context#kind-}"; done
    exit 0 ;;
  k3d-*)
    k3d image import "${images[@]}" -c "${context#k3d-}"
    exit 0 ;;
  docker-desktop) ;;
  *)
    echo "Context '$context' is not a laptop cluster: push the images to a registry instead (make push)."
    exit 1 ;;
esac

ns=kube-system
pod=trip-organizer-image-loader
cleanup() { kubectl -n "$ns" delete pod "$pod" --ignore-not-found --wait=false >/dev/null; }
trap cleanup EXIT

kubectl -n "$ns" apply -f - >/dev/null <<YAML
apiVersion: v1
kind: Pod
metadata:
  name: $pod
  labels: { app: trip-organizer-image-loader }
spec:
  restartPolicy: Never
  containers:
    - name: ctr
      image: busybox:1.37
      command: ["sleep", "900"]
      securityContext: { privileged: true }
      volumeMounts:
        - { name: sock, mountPath: /run/containerd/containerd.sock }
        - { name: ctr, mountPath: /usr/local/bin/ctr }
  volumes:
    - name: sock
      hostPath: { path: /run/containerd/containerd.sock, type: Socket }
    - name: ctr
      hostPath: { path: /usr/local/bin/ctr, type: File }
YAML
kubectl -n "$ns" wait --for=condition=Ready "pod/$pod" --timeout=120s >/dev/null

platform="linux/$(kubectl get node -o jsonpath='{.items[0].status.nodeInfo.architecture}')"
for image in "${images[@]}"; do
  echo "Loading $image ($platform)"
  docker save --platform "$platform" "$image" \
    | kubectl -n "$ns" exec -i "$pod" -- ctr -n k8s.io images import --platform "$platform" -
done
