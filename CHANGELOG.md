# Changelog

## [1.15.0](https://github.com/benjr70/Smart-Smoker-V2/compare/v1.14.0...v1.15.0) (2026-12-24)


### Features

* **backend:** Active Cook module — snapshot, idle rule, and the reading callers moved over ([#764](https://github.com/benjr70/Smart-Smoker-V2/issues/764)) ([5c55d87](https://github.com/benjr70/Smart-Smoker-V2/commit/5c55d878bbbcf6f9ac6c9edbbf2bd2aedc87a169))
* **backend:** attaching child records to the Active Cook ([#751](https://github.com/benjr70/Smart-Smoker-V2/issues/751)) ([#767](https://github.com/benjr70/Smart-Smoker-V2/issues/767)) ([02ff965](https://github.com/benjr70/Smart-Smoker-V2/commit/02ff965ac746dc76a90acbbb4efaf43d443f6b60))
* **backend:** auto-stop, clear and deleting the Active Cook ([#753](https://github.com/benjr70/Smart-Smoker-V2/issues/753)) ([#775](https://github.com/benjr70/Smart-Smoker-V2/issues/775)) ([124b1fa](https://github.com/benjr70/Smart-Smoker-V2/commit/124b1fa5ead650ab4411edde9d8abc898c57e531))
* **backend:** delete the leftovers — State module, current-smoke helper, raw state routes ([#754](https://github.com/benjr70/Smart-Smoker-V2/issues/754)) ([#776](https://github.com/benjr70/Smart-Smoker-V2/issues/776)) ([deb5267](https://github.com/benjr70/Smart-Smoker-V2/commit/deb526739d5c9092e2efb8b8c9bb79d42d4656f1))
* **backend:** start, toggle, pull and finish owned by the Active Cook ([#752](https://github.com/benjr70/Smart-Smoker-V2/issues/752)) ([#774](https://github.com/benjr70/Smart-Smoker-V2/issues/774)) ([2e82f66](https://github.com/benjr70/Smart-Smoker-V2/commit/2e82f66fd82e2d10ab15d9f9bcfb0cfe4f8d6d44))
* **deps:** migrate backend and device-service from NestJS 8 to NestJS 11 ([#809](https://github.com/benjr70/Smart-Smoker-V2/issues/809)) ([9848504](https://github.com/benjr70/Smart-Smoker-V2/commit/98485048650cf9e2131d0df39b2f442e79b7137b))
* **notifications:** Falling Temperature alert for a chamber on its way down ([#817](https://github.com/benjr70/Smart-Smoker-V2/issues/817)) ([0c7dc17](https://github.com/benjr70/Smart-Smoker-V2/commit/0c7dc17a36e35277252bb7879a7af3693975c3d7))
* **paperclip:** mirror wayfinder Slices into Paperclip tasks ([#763](https://github.com/benjr70/Smart-Smoker-V2/issues/763)) ([89709ea](https://github.com/benjr70/Smart-Smoker-V2/commit/89709eaa8167a3b4e577c32032aac6c5f29a42cd))
* **paperclip:** queue Dependabot PRs for the Developer, one at a time ([#772](https://github.com/benjr70/Smart-Smoker-V2/issues/772)) ([4cae08c](https://github.com/benjr70/Smart-Smoker-V2/commit/4cae08cb7928ab5452f273ec0e5a6208760fcabf))
* **paperclip:** wake the Developer when a PR conflicts with master ([#766](https://github.com/benjr70/Smart-Smoker-V2/issues/766)) ([88d0c62](https://github.com/benjr70/Smart-Smoker-V2/commit/88d0c6215db5125a3cf6f029b977f407c6eeb785))


### Bug Fixes

* **frontend:** smoke temperature rows take their chart line's colour ([#816](https://github.com/benjr70/Smart-Smoker-V2/issues/816)) ([7f90a78](https://github.com/benjr70/Smart-Smoker-V2/commit/7f90a789f153f987454b62a0e3ef6c188df75768))
* **frontend:** stop the Review screen reading children a cook has no id for ([#808](https://github.com/benjr70/Smart-Smoker-V2/issues/808)) ([19e8b58](https://github.com/benjr70/Smart-Smoker-V2/commit/19e8b58bd82fc067e14b005540cfcd15feb595d5))
* **paperclip:** deps queue ignores child tasks that copy the Source line ([#812](https://github.com/benjr70/Smart-Smoker-V2/issues/812)) ([4594bef](https://github.com/benjr70/Smart-Smoker-V2/commit/4594bef0a90461599dbb53e42682fd1c6fae6926))
* **temps:** every read of a cook's series includes its first reading ([#762](https://github.com/benjr70/Smart-Smoker-V2/issues/762)) ([9e1abf4](https://github.com/benjr70/Smart-Smoker-V2/commit/9e1abf47c91a23a90558c3dcf0857afb50d3f5b5))

## [1.14.0](https://github.com/benjr70/Smart-Smoker-V2/compare/v1.13.0...v1.14.0) (2026-10-14)


### Features

* **agent:** add deps-gate decision gate for Dependabot PR merges ([#665](https://github.com/benjr70/Smart-Smoker-V2/issues/665)) ([022a7f7](https://github.com/benjr70/Smart-Smoker-V2/commit/022a7f7018e35724221c7eed6ef7efcc7ced8917))
* **agent:** deps-land lane, PR Triage wiring, deps: report line and glossary ([#667](https://github.com/benjr70/Smart-Smoker-V2/issues/667)) ([2ef158f](https://github.com/benjr70/Smart-Smoker-V2/commit/2ef158fc17c48d72a20c5d4420404993d9db13f6))
* **agent:** deps-lane text transforms for retitle, checklist inject and sha-keyed markers ([#662](https://github.com/benjr70/Smart-Smoker-V2/issues/662)) ([d96f363](https://github.com/benjr70/Smart-Smoker-V2/commit/d96f363813bdaa9784fdd0a15063e9aea3cf35d8))
* **agent:** PR Triage detects, classifies, ranks and resumes Dependabot PRs ([#664](https://github.com/benjr70/Smart-Smoker-V2/issues/664)) ([01ef2bc](https://github.com/benjr70/Smart-Smoker-V2/commit/01ef2bc79b81aa2229ad9be38134bffc209aeed6))
* **agent:** pr-watch --bot mode for the Dependabot CI wait and fix loop ([#666](https://github.com/benjr70/Smart-Smoker-V2/issues/666)) ([4e158ba](https://github.com/benjr70/Smart-Smoker-V2/commit/4e158ba0a92f8dd2fa3bd913a143e31d58da3a13))
* **frontend:** add LiteRT-LM extractor adapter for Voice Fill ([#725](https://github.com/benjr70/Smart-Smoker-V2/issues/725)) ([886f4ae](https://github.com/benjr70/Smart-Smoker-V2/commit/886f4aefafc9da4474350cc0f77017cc2f4be56c))
* **frontend:** add Moonshine speech adapter for Voice Fill ([#724](https://github.com/benjr70/Smart-Smoker-V2/issues/724)) ([c15bce9](https://github.com/benjr70/Smart-Smoker-V2/commit/c15bce995bc992cdfaaae125868270162bb1c9c5))
* **frontend:** add nothing-to-fill, problem, microphone-blocked and fix-the-text states to the Voice Fill sheet ([#720](https://github.com/benjr70/Smart-Smoker-V2/issues/720)) ([bb5be80](https://github.com/benjr70/Smart-Smoker-V2/commit/bb5be8070ef26bd56676a751c96eb1d8a73373ec))
* **frontend:** add Transformers.js adapters for Voice Fill ([#745](https://github.com/benjr70/Smart-Smoker-V2/issues/745)) ([d83a274](https://github.com/benjr70/Smart-Smoker-V2/commit/d83a27493faa6522ee896653b572e3c0d68bfe0e))
* **frontend:** add Voice Fill extraction contract for pre-smoke and post-smoke ([#716](https://github.com/benjr70/Smart-Smoker-V2/issues/716)) ([27bf668](https://github.com/benjr70/Smart-Smoker-V2/commit/27bf668169970603fbaf1866f05d1e036196f156))
* **frontend:** add Voice Fill extraction contract for the smoke screen ([#717](https://github.com/benjr70/Smart-Smoker-V2/issues/717)) ([6fa2474](https://github.com/benjr70/Smart-Smoker-V2/commit/6fa24740c0abd1b6ffa16bfef95030f6c43677cb))
* **frontend:** add Voice Fill model library, settings card and not-ready pill ([#723](https://github.com/benjr70/Smart-Smoker-V2/issues/723)) ([e307b5f](https://github.com/benjr70/Smart-Smoker-V2/commit/e307b5fa1d74fb83c4148498f32dc4288a19cc0b))
* **frontend:** add Voice Fill to the post-smoke screen ([#721](https://github.com/benjr70/Smart-Smoker-V2/issues/721)) ([45b726e](https://github.com/benjr70/Smart-Smoker-V2/commit/45b726e5ab04442cb097dacab94874486a3a2fa2))
* **frontend:** add Voice Fill to the smoke screen ([#722](https://github.com/benjr70/Smart-Smoker-V2/issues/722)) ([e0f7093](https://github.com/benjr70/Smart-Smoker-V2/commit/e0f709366732e87a623fe331bfee3dc68170c2ba))
* **frontend:** add Voice Fill tracer on the pre-smoke screen with fake models ([#718](https://github.com/benjr70/Smart-Smoker-V2/issues/718)) ([da2f71c](https://github.com/benjr70/Smart-Smoker-V2/commit/da2f71c1ad3f818ccc07de036b4b7ec9a54b10e0))
* **frontend:** add WebLLM extractor adapter for Voice Fill ([#746](https://github.com/benjr70/Smart-Smoker-V2/issues/746)) ([2d7ecde](https://github.com/benjr70/Smart-Smoker-V2/commit/2d7ecde197286d60b3dabc9bc796435a278e6ac5))
* **frontend:** send cross-origin isolation headers from nginx and the dev server ([#715](https://github.com/benjr70/Smart-Smoker-V2/issues/715)) ([c841caa](https://github.com/benjr70/Smart-Smoker-V2/commit/c841caa29b6af7aeea12afe8861bbca4bfd644f7))
* **verify-pr:** add Bot-PR checklist file and parser guard test ([#661](https://github.com/benjr70/Smart-Smoker-V2/issues/661)) ([047b1ac](https://github.com/benjr70/Smart-Smoker-V2/commit/047b1acabe4364a6da49072b0bf804477537a6da))


### Bug Fixes

* **agent:** the Host extension probes the smoke browser by launching it ([#686](https://github.com/benjr70/Smart-Smoker-V2/issues/686)) ([2e4e7ad](https://github.com/benjr70/Smart-Smoker-V2/commit/2e4e7add6ad5c237c054afebb80bc572e55cd40c))
* **ci:** bump workspace versions in package-lock.json on release ([#747](https://github.com/benjr70/Smart-Smoker-V2/issues/747)) ([443f950](https://github.com/benjr70/Smart-Smoker-V2/commit/443f9501d4e3fc3399cd2c2dc18d4d54443b88c5))
* **ci:** free runner disk before the e2e image pull ([#743](https://github.com/benjr70/Smart-Smoker-V2/issues/743)) ([6d756a9](https://github.com/benjr70/Smart-Smoker-V2/commit/6d756a9f025a2133a5b7ed9bd189046d27936fd7))

## [1.13.0](https://github.com/benjr70/Smart-Smoker-V2/compare/v1.12.0...v1.13.0) (2026-09-01)


### Features

* **agent:** /afk-resolve skill and pick-wayfinder routing ([#599](https://github.com/benjr70/Smart-Smoker-V2/issues/599)) ([5957f60](https://github.com/benjr70/Smart-Smoker-V2/commit/5957f608f41c81b2c415f249b9a9f5ae0f6f994a))
* **agent:** dashboard fire kinds, Wayfinder tile, Maps card, docs-only badge ([#596](https://github.com/benjr70/Smart-Smoker-V2/issues/596)) ([f851e6c](https://github.com/benjr70/Smart-Smoker-V2/commit/f851e6c75a7fea8486fc9b206d537ffc4fdb71f6))
* **agent:** docs-only merge gate and docs-merge triage reason ([#595](https://github.com/benjr70/Smart-Smoker-V2/issues/595)) ([fd315b7](https://github.com/benjr70/Smart-Smoker-V2/commit/fd315b7353ea9b6e022edb59fe2f8929a29b1492))
* **agent:** picker reads native blockedBy and skips human-claimed issues ([#593](https://github.com/benjr70/Smart-Smoker-V2/issues/593)) ([7e92e1a](https://github.com/benjr70/Smart-Smoker-V2/commit/7e92e1ab893f15a893a0f48edac4db2c89c3c99c))
* **agent:** repo-local to-tickets/to-spec/wayfinder forks, drop PRD skills ([#594](https://github.com/benjr70/Smart-Smoker-V2/issues/594)) ([e5f3d40](https://github.com/benjr70/Smart-Smoker-V2/commit/e5f3d40d107f4a54e353e2ac30dfb1111d1d54e7))
* **backend:** decimated temps series endpoint ([#622](https://github.com/benjr70/Smart-Smoker-V2/issues/622)) ([8548ec7](https://github.com/benjr70/Smart-Smoker-V2/commit/8548ec766e4a5a9cbdb48efc011441cafba89168))
* **backend:** off-schedule serve-plan push alert ([#629](https://github.com/benjr70/Smart-Smoker-V2/issues/629)) ([c53756f](https://github.com/benjr70/Smart-Smoker-V2/commit/c53756f3fdbef62463a552d35d37d74f89cbfeab))
* **backend:** per-smoke serve plan and server-side verdict ([#624](https://github.com/benjr70/Smart-Smoker-V2/issues/624)) ([82a9db6](https://github.com/benjr70/Smart-Smoker-V2/commit/82a9db661a52f8f22ebf5d2d49aa58fd579548a9))
* **frontend:** compare screen shell and compare data hook ([#625](https://github.com/benjr70/Smart-Smoker-V2/issues/625)) ([8bc64e8](https://github.com/benjr70/Smart-Smoker-V2/commit/8bc64e89ad1a6d840b66177218b41ba0b7176fe6))
* **frontend:** compare step diffs and ratings deltas ([#631](https://github.com/benjr70/Smart-Smoker-V2/issues/631)) ([c4dd182](https://github.com/benjr70/Smart-Smoker-V2/commit/c4dd182d13de3e354cb45444cf87b0da341f55c9))
* **frontend:** serve plan card on the smoke step ([#628](https://github.com/benjr70/Smart-Smoker-V2/issues/628)) ([d0c3362](https://github.com/benjr70/Smart-Smoker-V2/commit/d0c336231f46f7edccf95478890301c9f3cf2864))
* **monorepo:** chart scrub, stamp rails and footer on compare overlay ([#633](https://github.com/benjr70/Smart-Smoker-V2/issues/633)) ([84215ea](https://github.com/benjr70/Smart-Smoker-V2/commit/84215ea4fc9c49c79410c6bff4bdc369a800680a))
* **monorepo:** CompareChart overlay for two cooks on one elapsed axis ([#627](https://github.com/benjr70/Smart-Smoker-V2/issues/627)) ([5d29263](https://github.com/benjr70/Smart-Smoker-V2/commit/5d292635c35c3d9426e05171e07ed872a038c376))
* **monorepo:** open-source project metadata, contributor docs and VAPID_CONTACT ([#570](https://github.com/benjr70/Smart-Smoker-V2/issues/570)) ([113376b](https://github.com/benjr70/Smart-Smoker-V2/commit/113376b3934de8d5518b6bb7e51a4505f1baddaf))
* **monorepo:** pull stamp and Post-Smoke rest timer ([#630](https://github.com/benjr70/Smart-Smoker-V2/issues/630)) ([59519b6](https://github.com/benjr70/Smart-Smoker-V2/commit/59519b6526ae417d91be15c21cd3f40b463d72fc))
* **monorepo:** serve-plan settings block and During-the-cook settings card ([#609](https://github.com/benjr70/Smart-Smoker-V2/issues/609)) ([690d18c](https://github.com/benjr70/Smart-Smoker-V2/commit/690d18c1f0f5443089984d3b812003b34a4aaba2))
* **smoker:** serve status line and rest countdown on the touchscreen ([#632](https://github.com/benjr70/Smart-Smoker-V2/issues/632)) ([6d571fc](https://github.com/benjr70/Smart-Smoker-V2/commit/6d571fc492eab3b283334c32919cb1b7df43b8f8))


### Bug Fixes

* **agent:** Wayfinder tile AFK count reads wp_scan, not frontier badges ([#623](https://github.com/benjr70/Smart-Smoker-V2/issues/623)) ([4fa1a23](https://github.com/benjr70/Smart-Smoker-V2/commit/4fa1a231800020dafb070e065f8b1c2e2eb08bd4))

## [1.12.0](https://github.com/benjr70/Smart-Smoker-V2/compare/v1.11.0...v1.12.0) (2026-08-27)


### Features

* **backend:** heads-up push before probe reaches its target ([#556](https://github.com/benjr70/Smart-Smoker-V2/issues/556)) ([d1ee9e1](https://github.com/benjr70/Smart-Smoker-V2/commit/d1ee9e1e0ea1cb81d643ede9b897c1590848cb81))
* **monorepo:** cook log slice 1 — cook-events backend, socket and web EventLog card ([#562](https://github.com/benjr70/Smart-Smoker-V2/issues/562)) ([8b15607](https://github.com/benjr70/Smart-Smoker-V2/commit/8b15607fdb4feb6c5a01f5eb722582e4fc371ea2))
* **monorepo:** cook log slice 2 — event markers on the chart and a history cook log ([#563](https://github.com/benjr70/Smart-Smoker-V2/issues/563)) ([05935d3](https://github.com/benjr70/Smart-Smoker-V2/commit/05935d3ad3ee187f401b44d4674d956e690a558e))
* **monorepo:** cook log slice 2 — event markers on the chart and a history cook log ([#563](https://github.com/benjr70/Smart-Smoker-V2/issues/563)) ([16b7e18](https://github.com/benjr70/Smart-Smoker-V2/commit/16b7e1834b1593860e401ea10e0bdbe9f4a13d50))
* **monorepo:** cook log slice 3 — editable stamp catalogue, web StampEditor and socket sync ([#564](https://github.com/benjr70/Smart-Smoker-V2/issues/564)) ([7e7878e](https://github.com/benjr70/Smart-Smoker-V2/commit/7e7878e863656a4d68d607a2acc964004e19227f))
* **smoker:** touchscreen stamp bar, chart markers and catalogue sync ([#565](https://github.com/benjr70/Smart-Smoker-V2/issues/565)) ([e759443](https://github.com/benjr70/Smart-Smoker-V2/commit/e759443e59fc907eda2aed9acb4a001b6ab368d2))


### Bug Fixes

* **deploy:** stop prod disk filling with stale anon volumes and image tags ([#553](https://github.com/benjr70/Smart-Smoker-V2/issues/553)) ([5314c75](https://github.com/benjr70/Smart-Smoker-V2/commit/5314c754e673d73064220f4896e2b36409efbd32))

## [1.11.0](https://github.com/benjr70/Smart-Smoker-V2/compare/v1.10.0...v1.11.0) (2026-08-24)


### Features

* **backend:** auto-stop a stale cook when a post-gap reading arrives ([#549](https://github.com/benjr70/Smart-Smoker-V2/issues/549)) ([8a9a596](https://github.com/benjr70/Smart-Smoker-V2/commit/8a9a596d9c91e0be47eff42fe64670254162021c))
* **backend:** auto-stop stale cook via lazy timeline poll ([#546](https://github.com/benjr70/Smart-Smoker-V2/issues/546)) ([3df5f76](https://github.com/benjr70/Smart-Smoker-V2/commit/3df5f766910a94b6354ec2cc3842012d74f4bce6))
* **backend:** clip stored temp series to the cook's start/finish stamps ([#552](https://github.com/benjr70/Smart-Smoker-V2/issues/552)) ([e344f84](https://github.com/benjr70/Smart-Smoker-V2/commit/e344f84b20e3fd7381c86dfe394e91980b28957f))
* **backend:** heal legacy cook windows in stats rebuild ([#551](https://github.com/benjr70/Smart-Smoker-V2/issues/551)) ([9251326](https://github.com/benjr70/Smart-Smoker-V2/commit/92513269807c4ac7af750ceead0f1e981d1def8e))
* **backend:** push notification on cook auto-stop ([#550](https://github.com/benjr70/Smart-Smoker-V2/issues/550)) ([f97f2b6](https://github.com/benjr70/Smart-Smoker-V2/commit/f97f2b64377be990a9fff024b6c8514deb41026f))
* **monorepo:** add configurable auto-stop idle threshold setting ([#545](https://github.com/benjr70/Smart-Smoker-V2/issues/545)) ([e9216e6](https://github.com/benjr70/Smart-Smoker-V2/commit/e9216e69655505a4cfb8c47daa84b478fc78d8af))
* **monorepo:** prompt before smoking over an auto-stopped cook ([#547](https://github.com/benjr70/Smart-Smoker-V2/issues/547)) ([69740cd](https://github.com/benjr70/Smart-Smoker-V2/commit/69740cd69189f75de1e6f6c64d02a8f06e00ff3b))

## [1.10.0](https://github.com/benjr70/Smart-Smoker-V2/compare/v1.9.0...v1.10.0) (2026-08-22)


### Features

* **backend:** delete a smoke and its children in one server-side cascade ([#532](https://github.com/benjr70/Smart-Smoker-V2/issues/532)) ([9e02606](https://github.com/benjr70/Smart-Smoker-V2/commit/9e02606da78ed5c409d96a00f1e4ae77ab61ba9c))
* **backend:** serve stats from a stored, self-healing aggregate ([#534](https://github.com/benjr70/Smart-Smoker-V2/issues/534)) ([e46b853](https://github.com/benjr70/Smart-Smoker-V2/commit/e46b8533f2b76842c29bd8f5375515b8271ba21c))
* **backend:** stamp peak chamber at finish with lazy legacy backfill ([#535](https://github.com/benjr70/Smart-Smoker-V2/issues/535)) ([48cc4ac](https://github.com/benjr70/Smart-Smoker-V2/commit/48cc4ac234843ee7972ee1ce3f8759fadc14b352))
* **frontend:** full Stats screen parity with records, breakdowns and score bars ([#536](https://github.com/benjr70/Smart-Smoker-V2/issues/536)) ([b2fec9f](https://github.com/benjr70/Smart-Smoker-V2/commit/b2fec9f58f14f679808b9e7990eaf494eadb6252))
* **monorepo:** add stats aggregator, endpoint and Stats tab ([#533](https://github.com/benjr70/Smart-Smoker-V2/issues/533)) ([3b9f1bc](https://github.com/benjr70/Smart-Smoker-V2/commit/3b9f1bce987743fecc40ae3043ca127ef7b9c908))


### Bug Fixes

* **scripts:** stop pre-deploy backup from filling the disk ([#524](https://github.com/benjr70/Smart-Smoker-V2/issues/524)) ([87b9728](https://github.com/benjr70/Smart-Smoker-V2/commit/87b9728c9d408e4b9b7927f15474d90a9ea37b32))

## [1.9.0](https://github.com/benjr70/Smart-Smoker-V2/compare/v1.8.0...v1.9.0) (2026-08-17)


### Features

* **backend:** estimate when the running cook will be done ([#521](https://github.com/benjr70/Smart-Smoker-V2/issues/521)) ([78ea547](https://github.com/benjr70/Smart-Smoker-V2/commit/78ea5476a9ec5bd7c24fc6c1a0c3e56a479f0106))
* **frontend:** show when the running cook will be done ([#522](https://github.com/benjr70/Smart-Smoker-V2/issues/522)) ([32596b1](https://github.com/benjr70/Smart-Smoker-V2/commit/32596b1597f8b674f7e793700f70296b30f206cd))
* **smoker:** show when the running cook will be done on the top bar ([#523](https://github.com/benjr70/Smart-Smoker-V2/issues/523)) ([1b067bf](https://github.com/benjr70/Smart-Smoker-V2/commit/1b067bfc18d8488f13671a7842f1c8ff782221ad))


### Bug Fixes

* **backend:** resolve eslint parserOptions.project against the config dir ([#519](https://github.com/benjr70/Smart-Smoker-V2/issues/519)) ([127232a](https://github.com/benjr70/Smart-Smoker-V2/commit/127232a6b36938d023e8457a00d66611cd6fefa4))

## [1.8.0](https://github.com/benjr70/Smart-Smoker-V2/compare/v1.7.0...v1.8.0) (2026-08-16)


### Features

* **agent:** conventional PR titles for team-pickup and ralph ([#509](https://github.com/benjr70/Smart-Smoker-V2/issues/509)) ([10132ad](https://github.com/benjr70/Smart-Smoker-V2/commit/10132ada506ff3c87038654607d352d9941266a7))
* **agent:** turn-squash tools — pickup triage, CI wait, verify-pr boot ([#490](https://github.com/benjr70/Smart-Smoker-V2/issues/490)) ([8a01678](https://github.com/benjr70/Smart-Smoker-V2/commit/8a01678b7aa455cea258c4e8751738e763583c96))
* **ci:** PR-title validator script + advisory lint workflow ([#505](https://github.com/benjr70/Smart-Smoker-V2/issues/505)) ([6dfa55d](https://github.com/benjr70/Smart-Smoker-V2/commit/6dfa55d022b7d6ace55b8ccf62a6dca87498e3f1))
* **daemon:** finish outstanding PRs before new pickup ([#465](https://github.com/benjr70/Smart-Smoker-V2/issues/465)) ([7d522ce](https://github.com/benjr70/Smart-Smoker-V2/commit/7d522cec1d6b2f1d860202194721d1d95ed99ba1))
* **monorepo:** replace notification rule schema with structured settings, a pure alert engine and the chamber Temperature Alert ([#440](https://github.com/benjr70/Smart-Smoker-V2/issues/440)) ([bb8adf8](https://github.com/benjr70/Smart-Smoker-V2/commit/bb8adf8fd1907c699d3699f2b7a4b5f3defb5335)), closes [#419](https://github.com/benjr70/Smart-Smoker-V2/issues/419)
* **verify-pr:** post UI screenshots into the PR description ([#441](https://github.com/benjr70/Smart-Smoker-V2/issues/441)) ([0ad36bc](https://github.com/benjr70/Smart-Smoker-V2/commit/0ad36bc772ddaf155affcf138eb9baf047e5ae0a))


### Bug Fixes

* **agent:** Fable-aware usage gate, exit-0 exhaustion guard, opus fallback ([#508](https://github.com/benjr70/Smart-Smoker-V2/issues/508)) ([e61e82a](https://github.com/benjr70/Smart-Smoker-V2/commit/e61e82a9ad12ebd68d4b849bc4aa84e7b6533392))
* **compose:** make the device healthchecks actually run ([#436](https://github.com/benjr70/Smart-Smoker-V2/issues/436)) ([42c8b79](https://github.com/benjr70/Smart-Smoker-V2/commit/42c8b79f963cddf3a88f9b0fcea62d45959ab03b))
* **frontend:** match input field backgrounds to design in dark mode ([#518](https://github.com/benjr70/Smart-Smoker-V2/issues/518)) ([843c0da](https://github.com/benjr70/Smart-Smoker-V2/commit/843c0da70feceddcb989d47f0ba973de05c56c55))
