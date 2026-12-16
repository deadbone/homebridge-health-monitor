# Changelog

## 0.3.6-beta.0

**English**

- Update the development environment to Homebridge 2.5.1, TypeScript 6, Vitest 5 and ESLint 10.17.0. Update the indirect dependency cross-spawn to 7.1.2.
- Declare Node.js types for compilation and type the cached accessory test fixture. HomeKit behavior is unchanged.

**Français**

- Mettre à jour l’environnement de développement avec Homebridge 2.5.1, TypeScript 6, Vitest 5 et ESLint 10.17.0. La dépendance indirecte cross-spawn passe en 7.1.2.
- Déclarer les types Node.js pour la compilation et préciser le type de l’accessoire en cache utilisé dans les tests. Le comportement HomeKit reste inchangé.

## 0.3.5

**English**

- Declare HAP transport in the npm manifest for Homebridge verification.

**Français**

- Déclarer le protocole HAP dans le manifeste npm pour la vérification Homebridge.

## 0.3.4

**English**

- Add a transparent 100 × 100 PNG for Homebridge UI icon requests.
- Clarify how log timestamps determine alert windows and the timestamps in local history.

**Français**

- Fournir un PNG transparent de 100 × 100 px pour les demandes d’icône dans Homebridge UI.
- Préciser comment les horodatages du journal déterminent les fenêtres d’alerte et les dates de l’historique local.

## 0.3.3

**English**

- Recognize ciao mDNS socket warnings and structured Node.js exceptions and system errors in plain-text logs. Explicit severity markers take priority, and ANSI severity remains a fallback.
- With grouping enabled by default, trigger an alert when one group reaches its threshold within `repeatWindowSeconds`. Each group shares the same source, severity and message after trimming surrounding whitespace.
- Use timestamps from the log when available and the time of the scan for lines without a recognized timestamp. Set `groupRepeatedErrors` to `false` to count all eligible anomalies in `analysisWindowSeconds`.

**Français**

- Détecter en texte brut les avertissements de socket mDNS de ciao ainsi que les exceptions et erreurs système structurées de Node.js. Donner la priorité au niveau explicite et utiliser la couleur ANSI en dernier recours.
- Avec le regroupement activé par défaut, déclencher l’alerte lorsqu’un groupe atteint son seuil dans `repeatWindowSeconds`. Les lignes d’un groupe ont la même source, le même niveau et le même message après retrait des espaces aux extrémités.
- Utiliser l’horodatage du journal quand il est reconnu et l’heure de lecture sinon. Régler `groupRepeatedErrors` sur `false` pour compter toutes les anomalies admissibles dans `analysisWindowSeconds`.

## 0.3.3-beta.1

**English**

- Recognize ciao mDNS socket warnings and structured Node.js exceptions or system errors in plain-text logs.
- With grouping enabled, trigger each sensor when one anomaly repeats enough times in the repetition window. Disable grouping to count all eligible anomalies in the analysis window.

**Français**

- Reconnaître les avertissements de socket mDNS de ciao et les exceptions ou erreurs système structurées de Node.js dans les journaux en texte brut.
- Avec le regroupement activé, déclencher chaque capteur lorsqu’une même anomalie atteint son seuil dans la fenêtre des répétitions. Désactiver le regroupement pour compter toutes les anomalies admissibles dans la fenêtre d’analyse.

## 0.3.2

**English**

- Validate the plugin on Node.js 26 with Homebridge 2.5.0.

**Français**

- Valider le plugin sous Node.js 26 avec Homebridge 2.5.0.

## 0.3.1

- Test the restoration of cached HomeKit accessories when configuration is invalid and stabilize the log outage regression test.

## 0.3.0

- Add optional **Test ERROR** and **Test WARN** switches in HomeKit. Each runs a simulation on demand using the configured sensor threshold and turns off automatically. Simulated events stay in memory.

Activez **Expose HomeKit Test Switches** dans Homebridge UI pour ajouter les deux interrupteurs dans Maison. L’option est désactivée par défaut.

## 0.2.1

- Clarify the contact sensor states in Homebridge settings for both errors and warnings. Closed means no alert, and open means an active alert. Eve displays a closed sensor as “Contact Detected: Yes”.

Dans Eve, **« Contact détecté : Oui »** signifie que le capteur est fermé et qu’aucune alerte n’est active. La précision figure dans les réglages Homebridge des deux capteurs.

## 0.2.0

- Use HomeKit contact sensors by default for the main alert and the optional separate warning alert. Each can independently use a leak sensor, whose notifications may sound during Do Not Disturb.
- **Upgrade from 0.1.x:** Homebridge replaces existing leak sensors at the first restart unless the corresponding `errorSensorType` or `warningSensorType` is set to `leak` beforehand. After a replacement, set up activity notifications again and recreate automations tied to the old sensor.
- Keep automatic reset after a quiet period for both sensor types.
- Catch and log accessory update and history initialization errors so monitoring can continue.
- Build before packing so npm installs the published plugin without an install lifecycle script.

**Mise à jour depuis 0.1.x.** Contact devient le type par défaut pour les erreurs et les avertissements. Au premier redémarrage, Homebridge remplace les anciens capteurs de fuite. Pour conserver un capteur et ses automatisations, choisissez Fuite pour ce capteur avant ce redémarrage. Une notification de fuite peut sonner même en mode « Ne pas déranger ».

## 0.1.0

- Fix inode replacement, truncation, incomplete lines, split UTF-8 and overlapping log reads; bound per-cycle work and line buffering.
- Retry unavailable log files automatically, expose operational/fault state with standard HomeKit characteristics, and drain pending work during shutdown.
- Prefer explicit severity prefixes and native Homebridge ANSI levels; stop matching arbitrary words and trailing message brackets as sources.
- Add bounded per-source diagnostics, conservative repeated-error grouping, critical thresholds and explicit unknown states.
- Serialize atomic history writes, migrate existing records, redact common secrets and recover corrupt/oversized files without disabling detection.
- Prevent old anomaly evidence from reactivating an alert after quiet reset; retain active alerts during monitoring outages.
- Preserve the existing global sensor by default; optionally separate warnings into a second sensor with an independent threshold and alert state.
- Add configuration defaults, real-file integration tests, actual HAP service tests, and bilingual diagnostic/privacy/monitoring-limit documentation.
- Ignore log entries whose recognized timestamp is older than the analysis window so replayed entries cannot trigger stale alerts.
- Declare Node.js 22.12.0 as the minimum supported version, including Node.js 26.

## 0.1.0-beta.1

- Stop asynchronous monitor startup cleanly when shutdown happens during initialization.
- Close the log file handle if startup is cancelled after opening the log file.
- Add tests for entrypoint registration, cached accessory cleanup, history parsing, lazy log tail reads, and stopped-during-startup behavior.
- Raise test coverage above 90%.

## 0.1.0-alpha.8

- Guard Homebridge storage path resolution and platform startup so container restarts cannot loop because of a plugin startup exception.

## 0.1.0-alpha.7

- Made package verification independent of npm dry-run JSON output differences.

## 0.1.0-alpha.6

- Fixed package verification compatibility with npm versions that return a single dry-run package object instead of an array.

## 0.1.0-alpha.5

- Fixed package verification compatibility with npm versions that prefix dry-run package file paths.

## 0.1.0-alpha.4

- Added focused test coverage for configuration validation, log tailing, anomaly history, HomeKit accessory updates, platform config failure handling, and health monitor polling/reset behavior.
- Added global coverage thresholds to prevent test coverage regressions.

## 0.1.0

- Initial Homebridge Health Monitor implementation.
- Added read-only Homebridge log tailing that starts at end-of-file.
- Added conservative ERROR detection with optional WARN monitoring.
- Added one HomeKit Leak Sensor for health alerts.
- Added automatic alert reset after a quiet period.
- Added bounded JSON anomaly history in Homebridge storage.
- Added Homebridge UI schema, bilingual README, and package icon asset.
- Added GitHub Actions for CI, PR beta publication, tagged alpha and beta publication, and stable npm publication through Trusted Publishing.
