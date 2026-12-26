{{/* Names and labels. */}}
{{- define "trip.fullname" -}}
{{- if contains .Chart.Name .Release.Name -}}
{{- .Release.Name | trunc 50 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name .Chart.Name | trunc 50 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}

{{- define "trip.labels" -}}
app.kubernetes.io/name: {{ .Chart.Name }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version }}
{{- end -}}

{{- define "trip.selector" -}}
app.kubernetes.io/name: {{ .root.Chart.Name }}
app.kubernetes.io/instance: {{ .root.Release.Name }}
app.kubernetes.io/component: {{ .component }}
{{- end -}}

{{/* An image reference: registry/repository:tag, the tag defaulting to image.tag, then the chart's appVersion. */}}
{{- define "trip.image" -}}
{{- $registry := .root.Values.image.registry -}}
{{- $tag := .image.tag | default .root.Values.image.tag | default .root.Chart.AppVersion -}}
{{- if $registry -}}{{ printf "%s/%s:%s" $registry .image.repository $tag }}{{- else -}}{{ printf "%s:%s" .image.repository $tag }}{{- end -}}
{{- end -}}

{{- define "trip.secretName" -}}
{{- .Values.secrets.existingSecret | default (printf "%s-secrets" (include "trip.fullname" .)) -}}
{{- end -}}

{{/*
The bundled replica set, as the application user. Kubernetes fills in
$(MONGODB_PASSWORD) from the variable "trip.mongoEnv" defines just before it,
so the password must be URL-safe (hex, for example).
*/}}
{{- define "trip.mongoUri" -}}
{{- printf "mongodb://trip-organizer:$(MONGODB_PASSWORD)@%s-mongodb:27017/trip-organizer?replicaSet=rs0&directConnection=true&authSource=admin" (include "trip.fullname" .) -}}
{{- end -}}

{{/* DATABASE_URI: the bundled replica set, or the URI in the Secret. */}}
{{- define "trip.mongoEnv" -}}
{{- if .Values.mongodb.enabled }}
{{ include "trip.secretEnv" (dict "root" . "name" "MONGODB_PASSWORD" "key" "mongodbPassword") }}
- name: DATABASE_URI
  value: {{ include "trip.mongoUri" . | quote }}
{{- else }}
{{ include "trip.secretEnv" (dict "root" . "name" "DATABASE_URI" "key" "databaseUri") }}
{{- end }}
{{- end -}}

{{- define "trip.s3Endpoint" -}}
{{- if eq .Values.storage.mode "seaweedfs" -}}
{{- printf "http://%s-seaweedfs:8333" (include "trip.fullname" .) -}}
{{- else -}}
{{- .Values.storage.s3.endpoint -}}
{{- end -}}
{{- end -}}

{{/* A key from the app Secret as an environment variable. */}}
{{- define "trip.secretEnv" -}}
- name: {{ .name }}
  valueFrom:
    secretKeyRef:
      name: {{ include "trip.secretName" .root }}
      key: {{ .key }}
{{- end -}}

{{/* Environment shared by Parse Server and the workers. */}}
{{- define "trip.serverEnv" -}}
- name: NODE_ENV
  value: production
- name: PARSE_PUBLIC_SERVER_URL
  value: {{ printf "%s/parse" (trimSuffix "/" .Values.urls.api) | quote }}
- name: WEB_URL
  value: {{ .Values.urls.web | quote }}
- name: CORS_ORIGINS
  value: {{ .Values.urls.web | quote }}
- name: PARSE_APP_ID
  value: {{ .Values.config.appId | quote }}
- name: LOG_LEVEL
  value: {{ .Values.config.logLevel | quote }}
- name: SESSION_LENGTH_SECONDS
  value: {{ .Values.config.sessionLengthSeconds | quote }}
- name: MAIL_FROM
  value: {{ .Values.config.mailFrom | quote }}
- name: MASTER_KEY_IPS
  value: {{ .Values.config.masterKeyIps | quote }}
- name: TRUST_PROXY
  value: {{ .Values.config.trustProxy | quote }}
- name: ADMIN_EMAILS
  value: {{ required "config.adminEmails is required: who decides which organizers may start trips" .Values.config.adminEmails | quote }}
- name: VIDEO_MAX_MB
  value: {{ .Values.config.videoMaxMb | quote }}
- name: VIDEO_MAX_MINUTES
  value: {{ .Values.config.videoMaxMinutes | quote }}
- name: UPLOAD_TMP_DIR
  value: /tmp
- name: UPLOAD_TMP_BUDGET_MB
  value: {{ .Values.server.uploadTmpBudgetMb | quote }}
{{- with .Values.config.geocoderUrl }}
- name: GEOCODER_URL
  value: {{ . | quote }}
{{- end }}
{{- with .Values.config.routerUrl }}
- name: ROUTER_URL
  value: {{ . | quote }}
{{- end }}
{{- with .Values.config.mapTilesUrl }}
- name: MAP_TILES_URL
  value: {{ . | quote }}
{{- end }}
{{- with .Values.config.push.publicKey }}
- name: VAPID_PUBLIC_KEY
  value: {{ . | quote }}
- name: VAPID_SUBJECT
  value: {{ required "config.push.subject is required with config.push.publicKey: a mailto: or https: contact" $.Values.config.push.subject | quote }}
{{ include "trip.secretEnv" (dict "root" $ "name" "VAPID_PRIVATE_KEY" "key" "vapidPrivateKey") }}
{{- end }}
{{- with .Values.config.push.hosts }}
- name: PUSH_HOSTS
  value: {{ . | quote }}
{{- end }}
- name: AUTH_KEYCLOAK
  value: {{ ternary "on" "off" (.Values.config.keycloak.enabled | default false) | quote }}
{{- if .Values.config.keycloak.enabled }}
- name: KEYCLOAK_ISSUER
  value: {{ .Values.config.keycloak.issuer | quote }}
- name: KEYCLOAK_CLIENT_ID
  value: {{ .Values.config.keycloak.clientId | quote }}
{{- end }}
{{ include "trip.mongoEnv" . }}
{{ include "trip.secretEnv" (dict "root" . "name" "PARSE_MASTER_KEY" "key" "parseMasterKey") }}
{{ include "trip.secretEnv" (dict "root" . "name" "FILES_SIGNING_SECRET" "key" "filesSigningSecret") }}
{{- if .Values.mailpit.enabled }}
- name: SMTP_URL
  value: {{ printf "smtp://%s-mailpit:1025" (include "trip.fullname" .) | quote }}
{{- else }}
{{ include "trip.secretEnv" (dict "root" . "name" "SMTP_URL" "key" "smtpUrl") }}
{{- end }}
{{- if ne .Values.storage.mode "gridfs" }}
- name: S3_ENDPOINT
  value: {{ include "trip.s3Endpoint" . | quote }}
- name: S3_PUBLIC_ENDPOINT
  value: {{ .Values.urls.files | quote }}
- name: S3_BUCKET
  value: {{ .Values.storage.bucket | quote }}
- name: S3_REGION
  value: {{ .Values.storage.region | quote }}
{{ include "trip.secretEnv" (dict "root" . "name" "S3_ACCESS_KEY" "key" "s3AccessKey") }}
{{ include "trip.secretEnv" (dict "root" . "name" "S3_SECRET_KEY" "key" "s3SecretKey") }}
{{- end }}
{{- if .Values.redis.enabled }}
{{ include "trip.secretEnv" (dict "root" . "name" "REDIS_PASSWORD" "key" "redisPassword") }}
- name: LIVEQUERY_REDIS_URL
  value: {{ printf "redis://:$(REDIS_PASSWORD)@%s-redis:6379" (include "trip.fullname" .) | quote }}
{{- end }}
{{- end -}}

{{/* Writable scratch space on a read-only root filesystem. */}}
{{- define "trip.tmpVolume" -}}
- name: tmp
  emptyDir:
    sizeLimit: {{ .size }}
{{- end -}}
