# Wild Node Starter - Plan v4 (final)

Ein Node-Starter, der Enterprise-Grade-Basis und freie Stack-Wahl vereint:
Kern mit austauschbaren Adaptern, Profile für die erprobten Kombinationen,
Agent-Schicht aus Wild Agentic Starter.

Stand: Dezember 2026. Versionen vor dem Start erneut prüfen.

## Zielbild

Ein Projekt klont wild-node-starter, beantwortet die Setup-Fragen (HTTP-
Framework, ORM, Datenbank, RBAC ja/nein, Package Manager) und bekommt ein
lauffähiges, typisiertes Projekt mit Enterprise-Basics. Kein Lock-in: jeder
Adapter ist durch einen neuen ersetzbar, ohne den Kern anzufassen.

Serienregeln:

- Name: wild-node-starter. Die Serie läuft unter Node, nicht unter einem
  Framework.
- Alle Node-Templates sind TypeScript, strict, natives ESM. Kein JavaScript-
  Template in der Serie.

## Nutzung: drei Wege

1. Eigenen Stack bauen: git clone, dann ./scripts/setup.sh interaktiv. Der
   Wizard fragt Framework, ORM, Datenbank, RBAC, Package Manager und die
   Agent-Schicht (Wild Agentic Starter, Default ja), zeigt zu jeder Wahl den
   Support-Status und montiert den Stack. Alles, was als Adapter im Repo
   liegt, ist wählbar. Kombinationen ohne CI-Matrix laufen, werden aber als
   "custom, nicht supported" markiert.
2. Fertigen Stack nehmen: ./scripts/setup.sh --profile
   fastify-sequelize-rbac. Der Katalog liegt in profiles/, die README zeigt
   eine Matrix mit Support-Status pro Profil.
3. Ohne Git: Bei jedem Release baut die CI jedes supported Profil als ZIP mit
   Checksumme und hängt es an die Release-Seite. ZIP entpacken, Setup mit
   --profile laufen lassen, los.

Nach der Montage fragt das Setup, ob der Git-Verlauf frisch starten soll:
Template-.git verwerfen, git init, Initial-Commit. So baut das Projekt auf
dem Template auf, ohne dessen Historie zu erben. Manuelle Montage ohne
Wizard ist dokumentiert (docs/architecture/composition.md): Profile sind nur
JSON, der Mount-Schritt ist ein Skript.

## Das Strukturproblem und die Lösung

Framework (Fastify, Express) mal ORM (Sequelize, Prisma, Kysely, Drizzle,
TypeORM) mal Dialekt (SQLite, Postgres, MySQL, MariaDB) mal RBAC (ja, nein)
ergibt Dutzende Kombinationen. Drei Wege wurden abgewogen:

A) Ein Repo pro Kombination. Nicht wartbar, Dutzende Forks driften
   auseinander.
B) Freier Generator, der alles kann. Verspricht Kombinationen, die niemand
   testet. Genau das Gegenteil von enterprise-grade.
C) Ein Repo mit Ports und Adaptern, montiert über Profile. Gewählt.

Der Kern definiert schmale Verträge (Ports). Jeder Adapter implementiert
einen Port und muss eine gemeinsame Konformitätssuite bestehen. Ein Profil
ist die Auswahl { httpAdapter, dbAdapter, dialekt, featurePacks }. Das Setup
montiert das Profil, entfernt ungenutzte Adapter und bereinigt package.json.
Nur Profile, die in der CI laufen, gelten als unterstützt.

Damit gilt: Express statt Fastify ist ein neuer Adapter, Prisma statt
Sequelize ist ein neuer Adapter. Beide ändern den Kern nicht und werden
automatisch gegen dieselben Tests und dieselben Konventionen geprüft.

## Architektur: Ports and Adapters

Ports (im Kern, frameworkfrei):

- HttpPort: Server erstellen, Routen registrieren, starten, schließen,
  inject() für Tests. Ein Adapter kapselt Fastify oder Express vollständig.
- DatabasePort: connect, close, migrate, seed, transaction(fn), ping.
- AuthPort: authenticate(request) und authorize(principal, permission),
  Standard ist AllowAll mit deutlicher Warnung in Produktion.
- ModulePorts: pro Feature ein Repository-Vertrag (z.B. UsersRepository).

Adapter (austauschbar, je ein Ordner):

- src/adapters/http/fastify/ (v1), http/express/ (später)
- src/adapters/db/sequelize/ (v1), db/prisma/, db/kysely/, db/drizzle/,
  db/typeorm/ (später)
- src/adapters/auth/allow-all/ und features/rbac/ (v1)

Regeln:

- Der Kern importiert nie ein Framework oder ORM direkt. Nur der
  Kompositionspunkt src/compose.ts und die Adapter kennen Implementierungen.
- Jeder Adapter besteht die Konformitätssuite: tests/conformance/http/* und
  tests/conformance/db/* (Health, Fehlerform, Validierung, Migrationen,
  Transaktionen, Pagination).
- Ein neuer Adapter ist genau: Ordner, Dependencies, Konformität grün, Profil
  in der CI-Matrix. Mehr nicht.

RBAC als opt-in Feature-Pack:

- Der Kern kennt nur Principal (id, roles, permissions) und den AuthPort.
  Ohne Pack läuft ein AllowAll-Adapter, der in Produktion eine Warnung loggt
  und in der Doku als für echte Deployments ungeeignet markiert ist.
- Das RBAC-Pack bringt argon2, Sessions (secure-session beim Fastify-Adapter,
  express-session beim Express-Adapter), Login/Logout/me, Rollen, Permissions,
  requirePermission-Checks und Tests für beide Varianten.
- Das Setup fragt "Include RBAC?" (Default: N) und wählt das Profil. Später
  hinzufügen: Pack-Ordner kopieren, compose.ts umstellen, Migrationen laufen
  lassen.

Package Manager als Montage-Parameter:

- Unterstützt in v1: npm (Default) und pnpm. Dokumentiert und experimentell:
  yarn 4 und bun, bis die CI-Matrix für sie dauerhaft grün ist.
- Das Setup erkennt den aufrufenden Manager (npm_config_user_agent) und
  fragt nach, schreibt den packageManager-Feld mit exakt gepinnter Version,
  entfernt fremde Lockfiles und installiert mit der Wahl.
- Keine Corepack-Abhängigkeit (experimentell): Dockerfile und CI installieren
  den gewählten Manager explizit per npm i -g <pm>@<version>, gepinnt.
- Lockfile-Strategie: Das Template committet kein Lockfile. package.json
  pinnt exakte Versionen (.npmrc save-exact=true), das adoptierte Projekt
  erzeugt beim Setup sein Lockfile und committet es im Initial-Commit.
- Skripte bleiben PM-agnostisch: package.json-Skripte rufen lokale Binaries
  (tsc, vitest, eslint), keine npm-spezifischen Pfade. setup.sh nutzt die
  PM-API (install, run) generisch.
- CI-Matrix im Template: Jobs für npm und pnpm (install, typecheck, test,
  build). yarn und bun laufen informativ mit, bis sie grün sind.

Agent-Schicht als Montage-Option:

- Das Setup fragt "Include the Wild Agentic Starter layer? (Y/n)", Default ja.
  Die CLI bekommt dafür später --agent / --no-agent.
- Bei ja: Es wird nur die Instruktionsschicht vendored (AGENTS.md Hub,
  docs/rules, Bridge-Files, .github/copilot-instructions.md, prompt und
  instruction files), nicht die Forge-CI und nicht die Issue-Templates des
  Starters; die bringt der Node-Starter selbst mit. Nach dem Kopieren läuft
  derselbe Rebrand-Schritt wie im Starter (Projektname, Slug, Regel-Präfix,
  Copyright). MIT erlaubt das Vendoring; die Lizenzhinweise bleiben erhalten.
- Bei nein: Es entstehen keine Agent-Dateien. scripts/add-agent-kit.sh rüstet
  die Schicht später nachträglich nach, ohne den Rest anzufassen.
- Der CI-Drift-Check gegen wild-agentic-starter läuft nur, wenn die Schicht
  vorhanden ist. So bleibt ein Opt-out-Projekt wartungsfrei.

## Stack-Entscheidungen

D1 Runtime: Node.js 26 (Active LTS, EOL 2029), engines >= 24, CI auf 24 und
26. Natives ESM, tsx für Dev, tsc für Build.

D2 HTTP: Fastify 5 als erster Adapter. Express folgt als eigener Adapter,
kein zweites Repo.

D3 Validierung und Doku: TypeBox als Schema-Quelle, OpenAPI 3.1 aus den
Schemas. Beim Express-Adapter später TypeBox plus express-openapi-validator,
gleiche Schemas, gleiche Doku-Ausgabe.

D4 ORM: Sequelize 6.37.x bestätigt, mit dokumentiertem Risiko (Security-Only-
Status, v7 im Alpha) und Isolation über DatabasePort und Repository-Ports.
Prisma, Kysely, Drizzle und TypeORM sind vorgesehene Adapter, keiner davon in
v1.

D5 Dialekte: sqlite (Dev/Test), postgres (Produktion-Standard), mysql,
mariadb. Keine dialektspezifischen SQL-Strings in Migrationen, JSON über die
ORM-Abstraktion, Zeitstempel UTC, keine DB-Enums.

D6 Datenbank-Konventionen: snake_case (underscored), umkehrbare Migrationen,
idempotente Seeder, Soft-Delete optional pro Modell dokumentiert.

D7 Primärschlüssel: UUIDv7, erzeugt in der Anwendungsschicht (uuidv7-Paket,
kein DB-Default), Spaltentyp UUID. Ein Verhalten auf allen vier Dialekten,
sortierbar, verteilt erzeugbar. ADR-0004 hält die Begründung fest.

D8 Konfiguration: zod-validierte Env als einzige Quelle, kein process.env
außerhalb von src/config/env.ts.

D9 Fehler: RFC 9457 (problem+json), AppError-Taxonomie, zentraler Handler,
keine Stacktraces in Produktion, Fehlerkatalog in docs/architecture/errors.md.

D10 Logging und Betrieb: Pino mit Request-IDs, Redaction, JSON in Produktion,
/healthz, /readyz, Graceful Shutdown, /metrics hinter Env-Flag. OpenTelemetry
als dokumentierte Erweiterung.

D11 Security-Baseline: Security-Header (helmet beim Fastify-Adapter,
äquivalent beim Express-Adapter), CORS-Allowlist, Rate-Limit, Body-Limit.

D12 Testing: Vitest, Integrationstests über den HttpPort (inject), In-Memory-
SQLite für schnelle Läufe, Testcontainers lokal für Postgres und MySQL über
npm run test:db:local, CI mit Service-Containern. Coverage-Gate 80 Prozent.

D13 Qualität: ESLint flat config, Prettier, tsc --noEmit im CI, commitlint in
CI (Conventional Commits), husky als opt-in (npm run hooks:install).
Dependabot für Actions und npm.

D14 Ops: Multi-Stage-Dockerfile (node:26-slim, non-root, tini), .dockerignore,
compose-Profile pro Dialekt, Healthchecks, 12-Factor. PM-Wahl schreibt den
Install- und Run-Teil des Dockerfiles um.

D15 Agent-Schicht: optional und im Setup wählbar (Default: ja). Bei ja werden
die Dateien aus wild-agentic-starter vendored (nur die Instruktionsschicht,
nicht die Forge-CI des Starters), per Wizard umbenannt und über
sync-agent-kit.sh aktuell gehalten. Bei nein entstehen keine Agent-Dateien;
scripts/add-agent-kit.sh rüstet sie nach. CI-Drift-Check nur mit Schicht.

D16 API-Konventionen: /api/v1, kebab-case, Pagination { data, meta },
Filter-Allowlist, Sortierung explizit, alles im OpenAPI-Schema.

D17 Package Manager: npm und pnpm supported, yarn und bun dokumentiert und
experimentell, Corepack nicht vorausgesetzt, Lockfile gehört dem adoptierten
Projekt.

## Repo-Layout (Entwurf)

    src/
      compose.ts             Kompositionspunkt: wählt Adapter und Packs
      server.ts              Prozessstart, Graceful Shutdown
      config/env.ts          zod-validierte Konfiguration
      core/
        ports/http.ts        HttpPort, Route-Registrierung, inject
        ports/db.ts          DatabasePort
        ports/auth.ts        Principal, AuthPort
        errors.ts            AppError-Taxonomie, problem+json
        pagination.ts        Listen-Parameter
        logger.ts            Pino-Setup
      adapters/
        http/fastify/        Fastify-Implementierung des HttpPort
        http/express/        (später)
        db/sequelize/        Sequelize-Implementierung des DatabasePort
        db/prisma/           (später), db/kysely/, db/drizzle/, db/typeorm/
      features/
        users/               Beispielmodul: routes, controller, service,
                             repository, schemas, tests
        rbac/                opt-in: Sessions, argon2, Rollen, Permissions
        openapi/             Schema-Ausgabe
      db/
        migrations/          Umzug-Migrationen, umkehrbar
        seeders/             idempotente Seeder
    tests/
      conformance/           Vertragstests je Port
      integration/
      unit/
    profiles/
      fastify-sequelize-rbac.json      v1-Standard
      fastify-sequelize.json           v1 ohne RBAC
    docs/
      rules/                 Agent-Regeln (vendored)
      architecture/          Schichten, Fehlerkatalog, Dialekt-Matrix
      adr/                   0001 Node, 0002 Adapter-Architektur, 0003
                             Sequelize-Risiko, 0004 UUIDv7, 0005 RBAC-Pack,
                             0006 Dialekt-Matrix, 0007 Commit-Disziplin,
                             0008 Package Manager
    scripts/
      setup.sh / setup.ps1   Wizard: Profil, PM, Montage, Bereinigung
      sync-agent-kit.sh      Drift-Abgleich mit wild-agentic-starter
    AGENTS.md, CLAUDE.md, GEMINI.md, QWEN.md, CONVENTIONS.md

## Profile und Montage

Ein Profil ist eine JSON-Datei: { http: "fastify", db: "sequelize",
dialect: "postgres", features: ["rbac"] }. Der Package Manager ist kein
Profilbestandteil, sondern eine Montage-Option (npm, pnpm, yarn, bun).

Ablauf im Setup:

1. Fragen: Projektname, Slug, Regel-Präfix, Profil (Standard
   fastify-sequelize-rbac), Dialekt, Port, Package Manager.
2. Dateien aus dem Starter (AGENTS.md, docs/rules, Bridges) schreiben.
3. src/compose.ts auf die gewählten Adapter zeigen lassen.
4. Ungenutzte Adapter- und Feature-Ordner entfernen.
5. package.json auf die nötigen Dependencies reduzieren, PM-Wahl eintragen,
   fremde Lockfiles löschen, installieren.
6. Dockerfile-PM-Zeilen und CI-Workflows auf den gewählten Manager stellen.
7. Managed Blocks füllen (Commands, Conventions, .env, compose).
8. Git-Reinit auf Wunsch, Selbstcheck laufen lassen.

CI beweist jedes ausgelieferte Profil: Matrix-Job klont, montiert per
setup.sh --profile, typecheck, Tests, Build. Nur diese Profile sind
"supported" und stehen in der README-Matrix. Bei jedem Release zusätzlich:
ein ZIP pro supported Profil als Release-Asset, mit SHA-256-Checksumme.

## Phasen

P0 Entscheidungen und ADRs
ADR-0001 bis 0008, dieses Dokument als Plan im Repo, Namens- und
Paket-Scope-Klärung. Gate: ADRs reviewed, offene Fragen entschieden.

P1 Kern
HttpPort, DatabasePort, AuthPort, Fehler, Config, Logger, Health, Shutdown,
Konformitätssuite als Gerüst. Gate: check grün über npm und pnpm, Ports
frameworkfrei (kein Import von fastify/sequelize außerhalb der Adapter).

P2 Fastify- und Sequelize-Adapter plus Users-Slice
Fastify-Adapter, Sequelize-Adapter mit Dialekt-Umschaltung und UUIDv7,
Users-Modul, Montage-Skript MVP inklusive --profile. Gate: Profil
fastify-sequelize läuft, Migration up/down/up auf SQLite und Postgres,
Integrationstests grün.

P3 RBAC-Pack
argon2, Sessions, Rollen, Permissions, requirePermission, Profil ohne RBAC
mit AllowAll plus Produktionswarnung. Gate: beide Profile getestet, kein
Secret in Logs, 401/403-Semantik in Konformitätstests.

P4 CI-Matrix und PM-Matrix
Dialekte (SQLite lokal, Pg/MySQL/MariaDB via Service-Container im CI,
Testcontainers lokal), Profil-Matrix, PM-Matrix (npm, pnpm), Coverage-Gate.
Gate: alle Profile grün, Matrix dokumentiert.

P5 Ops
Dockerfile mit PM-Varianten, compose-Profile, CI für GitHub/GitLab/Gitea,
Dependabot. Gate: docker build plus compose up pro Dialekt-Profil, non-root,
sauberer Shutdown.

P6 Agent-Schicht
Vendoring, sync-agent-kit.sh, CI-Drift-Check, Setup-Integration mit beiden
Pfaden (mit und ohne Agent-Schicht), add-agent-kit.sh.
Gate: Setup in Scratch-Kopie end-to-end für beide Pfade, Drift-Check aktiv,
Opt-out-Projekt enthält keine Agent-Dateien.

P7 Doku und Release v1.0.0
README mit Profil- und PM-Matrix, docs/architecture, Fehlerkatalog, ADRs,
CHANGELOG, Release-Assets (ZIP pro Profil mit Checksumme).
Gate: frischer Clone, Setup, install, compose up: laufende App, dokumentiert
und im Browser verifiziert; ZIP-Assets herunterladbar und geprüft.

Nach v1.0.0, je ein eigener PR mit Konformitätslauf:
Express-Adapter, dann Prisma-, Kysely-, Drizzle- und TypeORM-Adapter.
Jeder neue Adapter veröffentlicht ein neues Profil und erscheint in der
README-Matrix. Kein Adapter wird versprochen, bevor seine Konformität läuft.

## Umsetzungsstatus (v1.0.0, 2026-12-10)

| Phase | Status | Anmerkung |
| --- | --- | --- |
| P0 Entscheidungen/ADRs | done | ADR-0001 bis 0008 |
| P1 Kern | done | Ports, Config, Logger, Fehler, Health, Shutdown, Tests |
| P2 Adapter und Users | done | Fastify, Sequelize (4 Dialekte), Wizard mit Profilen |
| P3 RBAC | done | AUTH_MODE=session, argon2id, Sessions, Rollen, Permissions |
| P4 CI- und PM-Matrix | done | Node 24/26 x npm/pnpm, Dialektmatrix auf GitHub |
| P5 Ops | done | Docker, Compose, CI für GitHub/GitLab/Gitea, Dependabot |
| P6 Agent-Schicht | done | add-agent-kit.mjs, Manifest, --check und CI-Drift-Step |
| P7 Doku und Release | done | README, docs/, CHANGELOG, OpenAPI, ZIP-Assets je Profil |

Abweichungen: Das Setup fragt RBAC nicht separat ab, sondern über das Profil
(auth-Feld). Die volle Dialektmatrix läuft nur auf GitHub; GitLab- und
Gitea-Pipelines bleiben Best-Effort (keine Instanzen verfügbar).
`create-wild-node` ist unter `packages/` implementiert und CI-getestet, aber
noch nicht auf npm veröffentlicht; weitere Adapter bleiben eigenen PRs
vorbehalten.

## Entscheidungen (final)

1. v1-Adapterscope: Fastify und Sequelize. Express, Prisma, Kysely, Drizzle
   und TypeORM kommen als eigene PRs nach v1.0.0, jedes mit
   Konformitätslauf und neuem Profil.
2. RBAC: Das Pack ist Teil von v1 (P3), aber das Setup fragt mit Default N.
   Wer RBAC will, wählt es im Wizard oder per Profil
   fastify-sequelize-rbac.
3. Package Manager: npm und pnpm sind supported und laufen in der CI-Matrix.
   yarn und bun sind dokumentiert und experimentell, bis ihre Jobs dauerhaft
   grün sind.
4. CLI: npx create-wild-node kommt nach v1. v1 nutzt clone plus setup.sh.
5. Agent-Schicht: im Setup wählbar, Default ja; CLI-Flag --agent/--no-agent
   kommt mit der CLI. Ohne Schicht entstehen keine Agent-Dateien,
   add-agent-kit.sh rüstet sie nach.
