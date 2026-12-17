# Changelog

## 2026-12-17 — Package metadata and documentation

- Use the public alias for package authorship and copyright. Refer to the manifest for compatibility and to npm for releases. HomeKit now displays the plugin name as the sensor manufacturer.
- Utiliser le pseudonyme public pour le paquet et la licence. Renvoyer au manifeste pour la compatibilité et à npm pour les publications. HomeKit affiche désormais le nom du plugin comme fabricant des capteurs.

## 2026-12-17 — Development tools

**English**

- Update the development environment to newer releases of Homebridge, TypeScript, Vitest and ESLint. Update the indirect dependency cross-spawn.
- Declare Node.js types for compilation and type the cached accessory test fixture. HomeKit behavior is unchanged.

**Français**

- Mettre à jour l’environnement de développement avec Homebridge, TypeScript, Vitest et ESLint. Mettre aussi à jour la dépendance indirecte cross-spawn.
- Déclarer les types Node.js pour la compilation et préciser le type de l’accessoire en cache utilisé dans les tests. Le comportement HomeKit reste inchangé.

## 2026-12-04 — HAP transport

**English**

- Declare HAP transport in the npm manifest for Homebridge verification.

**Français**

- Déclarer le protocole HAP dans le manifeste npm pour la vérification Homebridge.

## 2026-12-04 — Homebridge UI icon

**English**

- Add a transparent 100 × 100 PNG for Homebridge UI icon requests.
- Clarify how log timestamps determine alert windows and the timestamps in local history.

**Français**

- Fournir un PNG transparent de 100 × 100 px pour les demandes d’icône dans Homebridge UI.
- Préciser comment les horodatages du journal déterminent les fenêtres d’alerte et les dates de l’historique local.

## 2026-12-04 — Plain text log detection

**English**

- Recognize ciao mDNS socket warnings and structured Node.js exceptions and system errors in plain-text logs. Explicit severity markers take priority, and ANSI severity remains a fallback.
- With grouping enabled by default, trigger an alert when one group reaches its threshold within `repeatWindowSeconds`. Each group shares the same source, severity and message after trimming surrounding whitespace.
- Use timestamps from the log when available and the time of the scan for lines without a recognized timestamp. Set `groupRepeatedErrors` to `false` to count all eligible anomalies in `analysisWindowSeconds`.

**Français**

- Détecter en texte brut les avertissements de socket mDNS de ciao ainsi que les exceptions et erreurs système structurées de Node.js. Donner la priorité au niveau explicite et utiliser la couleur ANSI en dernier recours.
- Avec le regroupement activé par défaut, déclencher l’alerte lorsqu’un groupe atteint son seuil dans `repeatWindowSeconds`. Les lignes d’un groupe ont la même source, le même niveau et le même message après retrait des espaces aux extrémités.
- Utiliser l’horodatage du journal quand il est reconnu et l’heure de lecture sinon. Régler `groupRepeatedErrors` sur `false` pour compter toutes les anomalies admissibles dans `analysisWindowSeconds`.

## 2026-12-04 — Beta log detection

**English**

- Recognize ciao mDNS socket warnings and structured Node.js exceptions or system errors in plain-text logs.
- With grouping enabled, trigger each sensor when one anomaly repeats enough times in the repetition window. Disable grouping to count all eligible anomalies in the analysis window.

**Français**

- Reconnaître les avertissements de socket mDNS de ciao et les exceptions ou erreurs système structurées de Node.js dans les journaux en texte brut.
- Avec le regroupement activé, déclencher chaque capteur lorsqu’une même anomalie atteint son seuil dans la fenêtre des répétitions. Désactiver le regroupement pour compter toutes les anomalies admissibles dans la fenêtre d’analyse.

## 2026-11-21 — Node.js compatibility

**English**

- Validate the expanded Node.js support range with Homebridge.

**Français**

- Valider la prise en charge de nouvelles versions de Node.js avec Homebridge.

## 2026-11-20 — Cache restoration tests

- Test the restoration of cached HomeKit accessories when configuration is invalid and stabilize the log outage regression test.

## 2026-11-19 — Alert test switches

- Add optional **Test ERROR** and **Test WARN** switches in HomeKit. Each runs a simulation on demand using the configured sensor threshold and turns off automatically. Simulated events stay in memory.

Activez **Expose HomeKit Test Switches** dans Homebridge UI pour ajouter les deux interrupteurs dans Maison. L’option est désactivée par défaut.

## 2026-11-12 — Contact sensor states

- Clarify the contact sensor states in Homebridge settings for both errors and warnings. Closed means no alert, and open means an active alert. Eve displays a closed sensor as “Contact Detected: Yes”.

Dans Eve, **« Contact détecté : Oui »** signifie que le capteur est fermé et qu’aucune alerte n’est active. La précision figure dans les réglages Homebridge des deux capteurs.

## 2026-11-12 — Default sensor type

- Use HomeKit contact sensors by default for the main alert and the optional separate warning alert. Each can independently use a leak sensor, whose notifications may sound during Do Not Disturb.
- **Upgrading an existing leak sensor.** Homebridge replaces existing leak sensors at the first restart unless the corresponding `errorSensorType` or `warningSensorType` is set to `leak` beforehand. After a replacement, set up activity notifications again and recreate automations tied to the old sensor.
- Keep automatic reset after a quiet period for both sensor types.
- Catch and log accessory update and history initialization errors so monitoring can continue.
- Build before packing so npm installs the published plugin without an install lifecycle script.

**Mise à jour avec un capteur de fuite existant.** Contact devient le type par défaut pour les erreurs et les avertissements. Au premier redémarrage, Homebridge remplace les anciens capteurs de fuite. Pour conserver un capteur et ses automatisations, choisissez Fuite pour ce capteur avant ce redémarrage. Une notification de fuite peut sonner même en mode « Ne pas déranger ».

## 2026-11-12 — Log rotation and history

- Fix inode replacement, truncation, incomplete lines, split UTF-8 and overlapping log reads; bound per-cycle work and line buffering.
- Retry unavailable log files automatically, expose operational/fault state with standard HomeKit characteristics, and drain pending work during shutdown.
- Prefer explicit severity prefixes and native Homebridge ANSI levels; stop matching arbitrary words and trailing message brackets as sources.
- Add bounded per-source diagnostics, conservative repeated-error grouping, critical thresholds and explicit unknown states.
- Serialize atomic history writes, migrate existing records, redact common secrets and recover corrupt/oversized files without disabling detection.
- Prevent old anomaly evidence from reactivating an alert after quiet reset; retain active alerts during monitoring outages.
- Preserve the existing global sensor by default; optionally separate warnings into a second sensor with an independent threshold and alert state.
- Add configuration defaults, real-file integration tests, actual HAP service tests, and bilingual diagnostic/privacy/monitoring-limit documentation.
- Ignore log entries whose recognized timestamp is older than the analysis window so replayed entries cannot trigger stale alerts.
- Declare the minimum supported Node.js release in the manifest.

## 2026-07-26 — Shutdown during startup

- Stop asynchronous monitor startup cleanly when shutdown happens during initialization.
- Close the log file handle if startup is cancelled after opening the log file.
- Add tests for entrypoint registration, cached accessory cleanup, history parsing, lazy log tail reads, and stopped-during-startup behavior.
- Raise test coverage above 90%.

## 2026-07-26 — Storage path resolution

- Guard Homebridge storage path resolution and platform startup so container restarts cannot loop because of a plugin startup exception.

## 2026-07-23 — Archive verification

- Made package verification independent of npm dry-run JSON output differences.

## 2026-07-23 — Single package results

- Fixed package verification compatibility with npm versions that return a single dry-run package object instead of an array.

## 2026-07-23 — Package path prefixes

- Fixed package verification compatibility with npm versions that prefix dry-run package file paths.

## 2026-07-23 — Monitoring tests

- Added focused test coverage for configuration validation, log tailing, anomaly history, HomeKit accessory updates, platform config failure handling, and health monitor polling/reset behavior.
- Added global coverage thresholds to prevent test coverage regressions.

## Initial development

- Initial Homebridge Health Monitor implementation.
- Added read-only Homebridge log tailing that starts at end-of-file.
- Added conservative ERROR detection with optional WARN monitoring.
- Added one HomeKit Leak Sensor for health alerts.
- Added automatic alert reset after a quiet period.
- Added bounded JSON anomaly history in Homebridge storage.
- Added Homebridge UI schema, bilingual README, and package icon asset.
- Added GitHub Actions for CI, PR beta publication, tagged alpha and beta publication, and stable npm publication through Trusted Publishing.
