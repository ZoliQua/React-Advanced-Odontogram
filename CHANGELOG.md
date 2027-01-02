# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **New published artifact `spec/render.json`** (document shape 1.0.0; additive — no existing `spec/` file changes a byte, and
  the release bundle goes from 86 to 87 files). It says WHICH PARTS OF A DRAWING A FINDING SHOWS: 403 rules for the lateral view
  and 261 for the occlusal one, four context baselines each, and 26 complete vectors per view.

  `spec/geometry/` publishes the drawings and `spec/anatomy.json` says where each goes. Neither says what a finding does to one,
  and `axes.json` only half does: it carries an `svgLayer` for 21 of the 39 activations, and only for the ones whose activation is
  a clean id. Every restoration, every filling, the broken-crown variants, the radix and crown-prep substrates, the pulp glyphs and
  the per-surface recurrent-caries and defect markers are decided in `applyStateToSvgSingle`, with gates, compositions and
  severity-scaled opacity. A consumer reading only `axes.json` draws about half a chart and has no way to know it.

  Retyping that function in another language was not an option: the layer names follow conventions
  (`filling-{material}-{surface}`, `{material}-crown`, `subcaries-{surface}`) that look obvious enough to reproduce and are stated
  nowhere a consumer can read, and a convention guessed wrong draws a plausible chart that is quietly wrong.

  So the document is DERIVED BY RUNNING THE RENDERER, the same way `spec/perio-classification-vectors.json` is derived by running
  the derivation: each probe state is rendered onto a real measured template and the difference against a baseline is the rule.
  Nothing in it is transcribed, so nothing in it can disagree with the renderer it came from.

  It has two halves for the same reason the perio vectors do. `rules` are single-axis differences a consumer composes; `vectors`
  are complete states with their complete expected output, which is the only thing that can say the composition is right — a rule
  says what one finding does alone, and a chart is findings together. `src/__tests__/spec-render.test.ts` carries the reference
  composition (`resolveVisible`, exported from `src/spec/renderSpec.ts`) and holds it to all 26 vectors in both views.

  Three things the single-axis probes could not see, and each is published because a vector caught it:
  a finding the engine GATES on another field draws nothing when probed bare (a marginal-leakage marker needs a crown), so each
  probe is retried on a short list of published companion `seeds`; a finding that REPLACES another needs to be probed on top of
  what it replaces (a filling on a carious surface turns primary caries into recurrent caries); and a finding that SUPPRESSES
  another (an endodontic filling hides the pulp glyph a diagnosis switched on, a fixed restoration hides the implant attachment a
  prosthesis drew) is derived by rendering the pair and diffing it against what the already-published rules compose to.

  What it deliberately does NOT publish is the per-tooth gates (`ClinicalAxis.appliesWhen`), which are functions; `axes.json`
  already records that a gate exists. A consumer applying a rule to a finding the engine would have gated away draws it anyway, and
  that is the intended failure — the finding is in the document, and dropping it silently would be a chart that disagrees with its
  own data.

  The rules are derived from ONE template per view, and which one is load-bearing: a molar has no deciduous predecessor, so a molar
  template carries no milk-tooth artwork at all and probing on one publishes, for every milk tooth in every chart, a baseline that
  draws nothing. The upper first premolar (`14`/`14_occl`) carries the milk-tooth layers, the fissure sealant and the occlusal
  aspect's onlay and lingual artwork, and its switchable ids are a superset of every other template's in its view — which the test
  asserts per template and per id rather than trusting.

  Regenerate with `npm run spec:render`. Its freshness is asserted by `npm test` like every other `spec/` artifact, so the renderer
  cannot change without the published copy changing with it.

- **New published artifact `spec/anatomy.json`** (document shape 1.0.0; additive — no existing `spec/` file changes a byte, and
  the release bundle goes from 85 to 86 files). It says which `spec/geometry/` template draws each FDI tooth and how it is
  oriented: 32 permanent placements, 20 permanent occlusal, 20 deciduous and 8 deciduous occlusal.

  `spec/geometry/` publishes forty tooth drawings and deliberately says nothing about which tooth uses which — it cannot, because
  the engine draws one side of the mouth and mirrors the other, so thirty-two positions are served by sixteen templates. Without
  that map a consumer holding the geometry can draw a tooth but not a chart, which is exactly where the `odontogram` R package
  reached in its graphics phase.

  The map is not derivable from an axis, a value or a file name. It is a property of the ARTWORK — which quadrants were drawn, and
  what has to be done to a drawing to place it elsewhere — and it lives in `src/anatomy/measured.ts`. An implementation retyping it
  would be guessing at two things in particular: that `rotate` and `mirror` are both taken about the template's VIEWBOX CENTRE
  rather than its bounding box, and that `mirror` is a left-right reflection and not a top-bottom one. Either guess draws a
  plausible tooth in the wrong place, which is the kind of error a picture hides. `anatomy.json` therefore states the transform
  convention in words beside the data, and `src/__tests__/spec-anatomy.test.ts` asserts it does.

  Two of its tests are cross-artifact and run in both directions: every template a placement names must exist in
  `spec/geometry/index.json`, and every template the geometry publishes must be used by some placement. The pair is what makes it
  tight — dropping the `_occl` suffix produces template names that all exist, and is caught only by the second.

  Deciduous placements are keyed by the PERMANENT tooth the milk tooth occupies, because that is how the engine charts one: a milk
  tooth is a `toothSelection` on a permanent position, never a 5x or 7x number. The template they name is still the deciduous
  drawing.

  Regenerate with `npm run spec:anatomy`. Like every other `spec/` artifact its freshness is asserted by `npm test`, so the
  quadrant mapping cannot move without the published copy moving with it.

- **`spec/axes.json` now publishes `planService` per axis** (document shape 1.1.0 → 1.2.0, additive; all 44 axes otherwise
  byte-identical, every other published value unchanged). The flag says whether a PLANNED change on that axis becomes a
  `ServiceRequest` — i.e. whether the axis describes an INTERVENTION rather than a finding or an outcome.

  It is the one thing about an axis that its own shape cannot say. The plan chart may differ from the status chart on ANY axis, and
  `appendPlanServiceRequests` emits a request for only fourteen of them: the rest are expected OUTCOMES of some other planned service
  (the pulp is normal again after endodontic treatment, the pocket is shallower), and a `ServiceRequest` asking for "pulp: normal"
  would be nonsense. `PLAN_SERVICE_AXES` lived in `toFhirPlan.ts` and appeared nowhere in the published contract, so a second
  implementation writing bundles had no way to tell the two kinds apart and had to retype the list — with only the FIVE axes the
  `plan` conformance fixture happens to exercise to check it against, and nine left to drift in silence.

  The suite asserts the flag equals `PLAN_SERVICE_AXES` membership axis by axis, that the counts match, and — separately — that every
  id in that list names a real axis. The exporter filters `AXES` by the list, so an id naming no axis does nothing at all and says
  nothing about it; before the flag was published there was nothing that would have noticed.

- **`spec/axes.json` now publishes `valueGroups` — the complete group → value → coding map** (document shape 1.0.0 → 1.1.0, additive;
  all 44 axes byte-identical). `axes[].values` covers only the groups an axis OWNS. Three groups have no axis at all —
  `fillingSurfaces`, `radiographicDepth` and `fillingDefect` are per-surface scalar maps the exporter special-cases outside the
  registry — and their codes appeared nowhere in the document, so a consumer writing those components had to reconstruct them from
  the CodeSystem resource.

  That reconstruction is **ambiguous exactly where it matters**: a code belonging to several groups carries one group's display
  verbatim and the others as *unordered* `designation` values, with nothing saying which designation belongs to which group.
  `radiographicDepth`'s `none` is the reachable case — the published payload schema admits it, the exporter emits a component for
  it, and a CodeSystem-based reconstruction hands back `toothSelection`'s "No tooth status" instead of "No radiographic caries depth
  recorded". `orthoDrift`'s `mesial` against `fillingSurfaces`' `mesial` is the same trap on a different code.

  Published per group, read verbatim from `LOCAL_VALUE_MAPS`, so there is nothing to reconstruct. The groups an axis also owns are
  repeated rather than cross-referenced — a consumer reads one map — and the suite asserts the two copies agree, that the orphan set
  is exactly those three groups, that the two ambiguous displays really do differ, and that every published coding is what
  `valueConcept` actually emits.

- **`perio-classification-vectors.json` now publishes the payload REDUCTION as well as the derivation** (document shape 1.0.0 → 1.1.0,
  additive). The file published the clinical rules — input struct in, staging out — and nothing at all about where that input comes
  from. A second implementation could be exactly right about every one of the twenty-odd thresholds and still stage the wrong mouth,
  because the reduction is what decides which numbers the rules run on.

  Four of its decisions are invisible from the outside and each one moves a diagnosis. An **extraction socket and an unerupted tooth
  under the gum count as PRESENT** — only `none` and `implant` are absent — and presence is the extent denominator, so getting it
  wrong moves localized to generalized. The four approximal sites and the two mid sites reduce to **two independent maxima**, because
  the 2017 primary case definition is about interdental attachment loss specifically; one maximum over all six sites reports a buccal
  pocket as interdental and overstages. **%BOP is one whole-mouth number rounded to one decimal**, not a per-tooth average and not an
  integer. And bleeding charted on a site with no depth **counts in neither the numerator nor the denominator**, which is what keeps
  %BOP from exceeding 100.

  15 reduction vectors, each a complete chart payload with the derivation input the engine reduces it to, produced by running
  `buildDerivationInputFromPayload` at generation time. The site groups and the 32-position tooth order are published as data,
  read from the reduction itself rather than restated, and a test asserts the two site groups partition the six sites. A mutation
  probe confirms all four decisions above are load-bearing. Every one of the 45 existing derivation vectors is byte-identical.

- **`spec/dx-diagnoses.json` — the per-tooth diagnosis contract.** `axes.json` publishes the clinical vocabulary and
  `payload.schema.json` the document that carries it, but neither said which `Condition` resources a chart produces. That is a
  derivation: 27 coded diagnoses, five enum→diagnosis tables, three presence rules, an override channel, and a caries-depth
  refinement that reads two different per-surface scales and has to know which one a surface is currently on. None of it is
  lookup-able from the published data, and all of it is on the wire.

  The file publishes the catalog and the one WHO refinement the exporter applies as DATA, read from `src/dx/codes.ts` and
  `src/dx/refine.ts` and never restated, plus **57 input/output vectors** — one complete payload per branch of
  `deriveDentalDiagnoses`, with the expectation produced by running the live derivation. The derivation RULES are deliberately not
  published as a table: they have structure (an ordering, an override that replaces a code rather than adding one, a three-way OR,
  a presence gate that applies to some findings and not others), and a table pretending otherwise would describe them worse than the
  vectors do. The national coding packs and the ICD-10-CM refinement are not published: they are an export option, off by default,
  absent from every conformance fixture.

  The concrete case is the same as `perio-classification-vectors.json`'s, and sharper. `deriveCariesDetail` deliberately refuses to
  read `cariesSeverity` as a depth on a FILLED surface, because there the field holds a CARS activity score instead — and a legacy
  payload's hydrate infers the score 3 on exactly those surfaces. An implementation that missed that one predicate would publish
  "caries limited to enamel" from a number that never spoke about depth, on teeth nobody assessed radiographically. It is a single
  `if`, invisible from outside, and wrong in the direction of a confident false claim. One vector pins it, and a mutation probe
  confirms removing the predicate fails the suite.

  Coverage is asserted against the live catalog: every key is either covered by a vector or listed in `notDerivedPerTooth` with a
  reason, and an excuse that some vector contradicts fails too — so adding a diagnosis forces the decision instead of quietly
  shipping an uncovered code. Beyond coverage the suite asserts PAIRS, each differing in one input field and required to differ in a
  stated way: radiograph before severity, the ICDAS 3/4 boundary, the filled-surface refusal, the deepest-surface pool, chronic
  abscess with a sinus against acute without, cyst replacing the apical code where granuloma does not, and `suppress` allowed on an
  absent tooth where `add` is refused. A separate test builds each case's coding through `buildConditionCode`, the exporter's own
  function, so the published tables cannot describe a coding the export does not use.

  The same file also publishes the **case-level condition catalog** (28 regional/whole-mouth ICD-10 codes, their SNOMED slots, and
  which of them take a left/right/bilateral qualifier). Those are authored on `payload.case.caseConditions`, never derived, so there
  is nothing to write vectors for — but the published payload schema already carries the keys and the laterality enum, and could not
  say what any key MEANS or which ones lateralize at all. The laterality `bodySite` is checked through a real built bundle: a
  lateralizable key carries it, and a side given on a non-lateralizable key is dropped rather than written.

  Regenerated by `npm run spec:dx`; `src/__tests__/spec-dx.test.ts` fails the moment the live derivation stops matching the
  published file. Carried in the release bundle (now 85 files).

- **`conformance/fhir-golden.json` now publishes the payload that produced each bundle, not just the bundle.** The fixture was
  output-only, which quietly limited it to holding a READER to account: given a published bundle an implementation could check what it
  parsed out of it, because `roundtrip-golden.json` publishes the expected parse. A WRITER had nothing. The payload that produced each
  published bundle lived in `src/__tests__/parity/matrix.ts`, a test file that is not part of the published contract and is not in the
  release bundle, so there was no input a second implementation could feed its own builder and no output it could be measured against.
  A suite that publishes only outputs cannot verify both halves of a round trip, and this one claimed to.

  Each entry is now `{ name, payload, bundle }` and the fixture is bidirectional: `write(payload)` must equal `bundle`, and
  `read(bundle)` must equal the round-trip golden. The published input is ASSERTED against the live case, not merely written, so it
  cannot drift away from the input that produced the published output. The bundle README gained the matched-set table and an explicit
  statement of why the reading expectation is not the writing input — parsing is lossy, and the fixtures publish exactly where.

  Every previously published bundle is byte-for-value identical and `roundtrip-golden.json` is untouched; the whole diff is 622 added
  lines and no deletions.

- **Three conformance fixtures for the three largest unpublished parts of the contract: `perio`, `perio-staged`, `plan`.** The four fixtures
  the goldens shipped with exercised 13 of the 60 per-tooth fields. The entire periodontal record, every graded index, the case-level
  block and the plan chart appeared in no published fixture at all: `appendPerioObservations` emitted nothing, `appendPerioCondition`
  derived "health" and emitted nothing (noted as a known gap when it was written), and `appendPlanServiceRequests` had nothing to emit. A
  second implementation could conform to the published goldens while getting all three completely wrong, which is the opposite of what a
  conformance fixture is for.

  `perio` charts every periodontal axis across five teeth: all six probing sites on one tooth, a signed gingival margin in all three
  states (a positive margin emits a recession component, a flush or coronal one does not), a site with a depth but no margin, bleeding
  and suppuration, furcation on all three entrance kinds an upper molar, a lower molar and an upper first premolar can have, plaque, PI,
  GI, keratinized gingiva, the implant-only Mombelli indices on an implant, and the four mucogingival enum axes that draw nothing.
  `perio-staged` adds the case block and findings severe enough to derive a real 2017 classification, so the engine's periodontitis
  `Condition` — K05.3 with its stage, grade and extent entries and its evidence references — is published for the first time. `plan`
  carries a plan chart that differs from status in three ways, so the `ServiceRequest` resources are published for the first time too.

  Together they take the published goldens from 24 to 51 resources and add six LOINC codes, the ICD-10 periodontitis code and five
  `ServiceRequest`s. The fixtures are appended at the END of `payloadCases()`, so every pre-existing golden entry is byte-identical — the
  whole diff is additive, which is what makes it reviewable.

  They also publish three asymmetries that were previously discoverable only by reading the source. Suppuration is exported nowhere and
  so never survives a FHIR round trip. Of the case block, only the four fields with evidence Observations — smoking status,
  cigarettes/day, diabetes status, HbA1c — come back; age, teeth lost to periodontitis and maximum bone loss do not. And the plan chart
  does not come back at all: `ServiceRequest`s are written and never read.

- **`npm run parity:conformance`** regenerates the two conformance goldens, the same seam the `spec/` artifacts use (`PARITY_WRITE=1`).
  Deliberately limited to those two: the SVG fingerprints and the API-surface golden pin this implementation's rendering and exports,
  where a diff is a regression rather than new coverage. The parity test now also asserts that the fixture count and every fixture NAME
  match the golden positionally, so a case inserted anywhere but the end fails loudly instead of silently comparing one fixture against
  another's frozen output.

- **`spec/axes.json` — the clinical-axis vocabulary, published as language-neutral JSON.** The engine's clinical contract has so far been
  machine-readable only in parts: `fhir/` describes the CODES, but nothing described the AXES that carry them — which field a code lives
  on, what kind of value it takes, which value means "nothing charted", which SVG layer it draws. A consumer outside TypeScript had to
  parse `src/registry/axes.ts` or guess, which is why the host hand-wrote its own `types.ts` (46 required + 15 optional fields) and
  shipped three silent-data-loss defects doing it.

  44 axes, 130 values, built by `buildAxisSpec()` (`src/spec/axisSpec.ts`) from the registry and published by `npm run spec:axes`. Like
  the `fhir/` terminology package it is a repo artifact, not an npm one — `files` is unchanged, so the published tarball is byte-identical.

  `src/__tests__/spec-axes.test.ts` guards it the way the FHIR artifacts' freshness test guards theirs: a plain run FAILS if the file on
  disk differs from what the registry produces. A published contract that can silently go stale is worse than none, because a consumer
  cannot tell. Beyond freshness it asserts the projection is faithful — every axis in registry order, every value non-empty and
  duplicate-free, every `skipValue` actually allowed, and the gate markings matching the registry exactly — and that nothing
  unserializable leaked. Each assertion was mutation-probed.

  **The registry's predicates are deliberately NOT published.** `appliesWhen` and `uiOptions[].when` are functions; a description of them
  would be guesswork. The spec records only that a gate exists (`gated`, `conditional`) and says so in its own `gatingNote`, because the
  consequence matters for analysis: a gated axis missing from a tooth record may mean "not charted" OR "did not apply to this tooth", and
  counting findings across a mouth on the former assumption would be wrong.

  This is the first half of a payload contract that has been an open item since issue #36. The JSON Schema for the document itself is the
  second half, below.

- **`spec/payload.schema.json` — the chart document, published as JSON Schema 2020-12.** The second half of the same contract:
  `axes.json` says what the clinical vocabulary is, this says what the document carrying it looks like. 61 per-tooth properties, 15
  case-level ones, the six probing sites, the five restorable surfaces, the FDI key rule, and every clinical bound — built by
  `buildPayloadSchema()` (`src/spec/payloadSchema.ts`) and published by `npm run spec:payload`. A repo artifact, not an npm one, like
  `fhir/` and `axes.json`; `files` is unchanged.

  **It is a PRODUCER contract, and the asymmetry is deliberate.** A document the engine exported validates, and a document that
  validates can be imported — but a document the engine can *import* does not necessarily validate. `hydrateState` is far more
  tolerant: it accepts missing keys, retired payload-1.x field names (`crownMaterial`, `bridgeUnit`, `pulpInflam`, `cariesDepths`, …)
  and out-of-range numbers, coercing or dropping each. A legacy payload is therefore rejected on purpose — those fields are migration
  inputs, not part of the current document, and listing them would make the schema describe a shape the engine never writes. The schema
  says this about itself, so a consumer cannot mistake which direction it holds in.

  Every vocabulary and every bound is READ from the module that enforces it at runtime, never retyped: the axis registry, the `VALID_*`
  sets, `PERIO_RANGES`, `CASE_META_RANGES`. So the published schema cannot state a rule the engine does not apply.

  `src/__tests__/spec-payload-schema.test.ts` (24 tests) guards it in four ways. Freshness, as for every generated artifact here.
  Well-formedness, by compiling it with `ajv` in STRICT mode — the one check a hand-rolled validator could not give, since strict mode
  is what rejects an unknown keyword, an unresolvable `$ref` or an ignored constraint, i.e. a schema that silently validates nothing.
  Acceptance, against REAL `getStatusChart()`/`getPlanChart()` exports — blank, charted across every axis group, with a case block, with
  a diverged plan — never against a document written to match the schema, which would prove nothing. And rejection, field by field:
  every `enum`, bound and closed object is a claim that can be silently wrong in the permissive direction, so the suite asserts a 16 mm
  pocket, an ICDAS 0, a `pi` grade of 0, a 5th-quadrant tooth key, a two-decimal HbA1c and a retired legacy field are each turned down.

  The load-bearing assertion is that the schema's per-tooth property list equals `Object.keys(serializeState(…))`, order included: a
  field added to the payload and forgotten in the schema fails the suite BY NAME. Mutation-probed — dropping one axis from the schema
  fails exactly five tests (freshness, the drift guard, registry faithfulness, and the two acceptance tests that chart it); adding a
  field to `serializeState` and not to the schema fails seven, every acceptance test included.

- **`spec/perio-classification-vectors.json` — the 2017 classification published as conformance vectors.** 45 input/output pairs for
  `derivePerioClassification`, one per branch, built by `buildPerioVectors()` (`src/spec/perioVectors.ts`) and published by
  `npm run spec:perio-vectors`. The two artifacts above publish the DATA; this publishes the BEHAVIOUR, because the staging rules are
  not a vocabulary a consumer can look up — they are twenty-odd thresholds and escalations whose interactions decide a clinical
  diagnosis.

  **The concrete case for it is PR #41**, which fixed a real staging bug: periodontitis tooth loss of 1-4 teeth failed to raise the
  stage to III. An independent reimplementation of `deriveStage` would have carried that bug too, and nothing would have signalled it
  when the TypeScript side was fixed. With these vectors a second implementation fails the moment it disagrees, and the fix has one
  home — the derivation changes, the vectors are regenerated, and every implementation sees the delta in one reviewable diff.

  Every `input` is written out COMPLETE: every tooth, every meta field, nothing left to a default or a helper, so a consumer feeds a
  case verbatim. The mouths are small and purpose-built — six to twelve teeth, chosen so each case's arithmetic is checkable by eye
  (1 of 6 affected is 17%, localized; 3 of 6 is 50%, generalized) — and a test asserts the completeness, because the moment one field
  is implicit the file stops being portable.

  The expectations are **not hand-written**: they come from running the engine's own derivation at generation time, which makes the file
  a faithful record rather than a second opinion about what the rules ought to say. Its value as a test is in being frozen —
  `src/__tests__/spec-perio-vectors.test.ts` (19 tests) fails whenever the live derivation stops agreeing with the published file, so a
  change in clinical behaviour cannot reach a release without someone regenerating these and reviewing the diff.

  Beyond coverage of all four output axes, the test asserts PAIRS: two cases differing in exactly one input field must differ in exactly
  one output axis. That is what pins a threshold to a value instead of merely visiting it — a coverage count alone would pass a
  derivation with every threshold off by one. Mutation-probed six ways, each failing only its own pair: re-introducing the #41 bug, and
  making the %BOP, HbA1c and cigarettes/day thresholds exclusive, reporting an unjudgeable grade as A instead of `indeterminate`, and
  gating the molar-incisor pattern behind the 30% split.

  Authoring the table surfaced one error of its own: a case meant to prove `localized` extent used teeth 16 and 15, which are
  arch-adjacent, so it never qualified as periodontitis and its extent came back `na`. Pinning the expectations to the real derivation is
  what caught it.

- **`spec/geometry/` — the 40 measured tooth templates published as polygon geometry.** The three artifacts above publish the clinical
  contract; this publishes the ANATOMY, which is the part a second implementation cannot reproduce from a description. One JSON document
  per template (plus `index.json`), built by `buildGeometry` in `tools/toothgen/geometry.py` and published by `npm run spec:geometry`
  (`python3 tools/toothgen/build_geometry.py`). A repo artifact, not an npm one, like `fhir/` and the rest of `spec/`; `files` is
  unchanged.

  **Why flattened rather than published as SVG.** The templates already ship as SVG, and anything that wants to draw the same teeth from
  them has to implement Bezier curves, elliptical arcs, `transform` matrices and inline CSS first. Flattened, each drawing is a list of
  points — `grid::polygonGrob` in R, `matplotlib.patches.Polygon` in Python, a vertex buffer anywhere else, with no system dependency
  and nothing to approximate. The planned R package's whole graphics case rests on this: two implementations drawing from the same rings
  are identical by construction rather than by effort.

  What flattening changes is stated in each document and bounded. Curves become polylines within `flattenTolerance` = 0.05 template
  units — 0.06% of a tooth's height, 0.58 of a device pixel on a 1000 px-tall rendering of a SINGLE tooth, which is already far larger
  than any chart draws one; coordinates keep three decimals, so rounding stays a tenth of that. `transform` matrices are applied and do
  not survive into the output, so a consumer never composes a matrix. Paint is NOT flattened: `style` is published declaration by
  declaration, verbatim, including the `var(--odon-*, #fallback)` theme tokens that are the engine's own colour vocabulary, and gradient
  fills keep their `url(#id)` with the gradient under `paints` — so a second implementation renders the same colours under the same
  token names instead of guessing them. The clinical layer vocabulary (`caries-mesial`, `amalgam`, `calculus`, …) is published as an
  ordered tree with each layer's ancestor path, and every registration attribute (`data-cej-y`, `data-implant-platform-y`, the crown and
  cervical extents, the bridge anchors) verbatim as a string — the same values `measured.ts` derives the perio baseline from, not
  reformatted into numbers and rounded a second time.

  **The freshness contract is inverted, because the generator is Python.** Every other `spec/` artifact is rebuilt inside its own vitest
  test; reimplementing `tools/toothgen/svgpath.py` in TypeScript to do the same here would be a second definition of the hardest part of
  the artwork pipeline. So `index.json` records the sha256 of every template it was flattened from AND of every file it published, and
  `src/__tests__/spec-geometry.test.ts` (15 tests) hashes both on disk: regenerating the artwork without regenerating the geometry, or
  hand-editing a coordinate, fails `npm test` in CI, naming the template. It also asserts every fact the template's MARKUP carries —
  viewBox, registration, the layer ids in document order, one shape per drawable element in paint order, every gradient reference
  resolved, `data-active` uniformly `"1"` so omitting 16 000 copies of it stays honest.

  What a byte comparison cannot see is whether a polyline is still within tolerance of the curve it replaced — the generator would have
  to be wrong the same way twice. `tools/toothgen/test_geometry.py` (26 tests) checks that by SAMPLING the original Bezier and measuring
  each sample's distance to the published polygon, sharing no code with the flattener. That test immediately found a real defect in the
  first implementation: flatness measured against the chord's infinite LINE instead of the chord segment, which passes a cubic whose
  handles are collinear with the chord but overshoot its ends. Template 34 contains one (`c8.63,0,1.4,0,1.9,0` on a crown-margin
  outline), and it would have been published as a straight line 1.26 u from the curve it replaced. Both suites were mutation-probed nine
  ways; a cubic that is still not flat after 24 subdivisions now raises instead of silently degrading to a chord.

- **`odontogram-spec-<version>.tar.gz` — the whole published contract as one release asset.** `spec/`, the `fhir/` terminology package
  and two conformance goldens all exist and are each guarded, but a consumer in another language had to know which paths in a git tree
  matter, fetch them one by one, and had nothing to pin but a commit. `npm run spec:bundle` (`node tools/spec-bundle.mjs`, stdlib Node
  only) assembles them under one version number with a `MANIFEST.json` that digests every file and a README stating the contract's
  asymmetries, and the `v*` publish workflow builds it after the release's own type check and tests pass.

  It is kept as a workflow artifact unconditionally and attached to the release page when one exists. It deliberately does NOT create a
  release: that page is made by hand after the tag, and the workflow reports the remaining command as a GitHub notice rather than
  changing the process or swallowing the state.

  The bundle carries `roundtrip-golden.json` and `fhir-golden.json` and deliberately not the other parity goldens — `api-surface`,
  `shell-dom` and `svg-fingerprints` pin THIS implementation's TypeScript exports, React DOM and SVG attributes, and publishing them
  would invite a second implementation to conform to things that are not the contract. `src/__tests__/spec-bundle.test.ts` (10 tests)
  guards the assembly itself, which has no other test: that it is short of nothing (every ValueSet including the dotfile `.index.json`,
  every geometry file), wide by nothing (an allow-list of top-level names, no source), and that the versions on the tin are the ones the
  engine ships. A missing artifact raises rather than being skipped.

- **Primary dentition view.** `setDentitionView()` and `applyDentitionVisibility()` select the engine's
  existing 11–15/21–25/31–35/41–45 preset slots as a primary (deciduous) view. Primary FDI 51–85 maps
  onto those slots; unhidden slots are seeded with the `milktooth` selection and slots outside the
  selected dentition or visible subset are hidden, not marked missing. A hidden tooth keeps its findings
  in the exports.

  The view only ever touches slots that carry NO finding, in either direction. A charted selection
  (missing, implant, radix) is never overwritten, and neither is a `tooth-base` slot that already holds
  caries, a filling, a crown or any other finding: `tooth-base` means only "present natural tooth", so
  redrawing such a slot as a milk tooth would move a permanent tooth's finding onto its predecessor. For
  the same reason a seeded slot that has since been charted is NOT restored on the way back — it stays a
  milk tooth in the permanent view, which is the clinically correct reading of a charted deciduous tooth
  among permanent ones (a persisting primary tooth). Clearing the finding makes the slot the view's
  again, and changing the selection by hand is always available. Findings and later selection changes
  are never cleared either way. The `milktooth` writes go through the dual-chart edit gate,
  so they follow the same status/plan rules as `applyPrimaryDentition()`.
  On the one path where that gate asks for confirmation the write is deferred, so the call is not
  synchronous there and the view changes only once the user accepts. The deferred write, including
  the status-to-plan mirror, runs against the instance the call named, not whichever chart is active
  when the user answers.
  It differs from the presets: `applyPrimaryDentition()` / `applyMixedDentition()` replace the whole
  mouth and leave the view at `permanent`; this function only switches the view on an existing chart,
  and the two do not track each other. `getDentitionView(instanceId?)` reads the view currently in
  effect — the counterpart a host needs to render its own toggle, since the deferral above means the
  call it made may not have taken effect yet. It returns a COPY, so mutating the result never reaches
  the engine. The `Dentition` and `DentitionView` types are exported.
- **Isolated chart instances.** `OdontogramProvider` accepts an optional `instanceId` (default
  `"default"`), and `initOdontogram`, `destroyOdontogram`, `getStatusChart`, `importStatus`,
  `setDentitionView` and `applyDentitionVisibility` accept the matching optional id. Two mounted charts
  keep separate clinical state; omitted ids still target the default instance, so the single-chart API
  is unchanged. Session and presentation settings remain shared. Plan-edit tracking is per instance,
  so plan edits in one chart do not mark teeth in another. `destroyOdontogram()` removes the capture
  listeners registered on the instance root, so a pointer event in a destroyed chart's leftover DOM
  cannot make that instance active again. Control ids are not namespaced yet: the guided tour and the
  perio-sidebar / export-modal label associations still resolve to the first chart, so they are not
  supported with more than one instance. `OdontogramProvider` also accepts `showDentitionViewToggle`
  (default `false`) to show the Permanent / Primary view switch in the topbar; the demo enables it.


### Security

- **`fhir/.npmrc` points the FHIR directory at the FHIR registry**, so an `npm install` run inside it cannot fetch a malicious
  namesake from npmjs.org. `fhir/` is a FHIR conformance package: it reuses the npm file format because the FHIR package
  specification prescribes it, and its `package.json` carries `"type": "Conformance"`, a value npm does not accept. Its one
  dependency, `hl7.fhir.r4.core`, is the official R4 core definitions package on the FHIR registry — but that name has been
  squatted on npmjs.org with malicious code (GHSA-qg8x-2hq5-hwf3, OpenSSF MAL-2025-22474), and the advisory's vulnerable range is
  `> 0`, so no version of the squatter is safe.

  Nothing here installs it, and that was verified rather than assumed: the root `package.json` declares no workspaces,
  `hl7.fhir.r4.core` appears nowhere in `package-lock.json`, there is no `fhir/node_modules`, and the published tarball ships only
  `dist` and `THIRD-PARTY-NOTICES.md`. What remained was the loaded gun: a contributor running `npm install` in that one directory
  would have resolved the name against npmjs.org. The registry line removes that path.

  The registry value was verified against the endpoint, not against documentation — `GET https://packages.fhir.org/hl7.fhir.r4.core`
  returns an npm packument whose `versions["4.0.1"].dist.tarball` is the Simplifier tarball for the exact version declared here.
  `packages2.fhir.org` 404s on that path and is not a substitute.

### Fixed

- **Six languages labelled the dentition-view toggle exactly like the primary-dentition preset button.** In `de`, `ja`, `ko`, `ru`, `sk`
  and `zh`, `dentition.primaryView` was byte-identical to `status.primaryDentition` (`Milchgebiss`, 乳歯列, 유치열,
  `Молочный прикус`, `Mliečny chrup`, 乳牙列 — the other eight languages all carried a "view" word). The two are
  different mechanisms and the documentation separates them carefully: the preset REWRITES the whole mouth, marking every non-primary
  slot missing and leaving the view at permanent, while the view only changes what is drawn and marks nothing missing. A German user
  therefore saw the same word on a destructive button in the Statuses card and on a harmless toggle in the header. The view side now
  reads `Milchgebiss-Ansicht` / 乳歯列表示 / 유치열 보기 / `Вид молочного прикуса` / `Zobrazenie mliečneho chrupu` /
  乳牙列视图, and `translations.test.ts` now asserts the two labels differ in every language, so the collision cannot come back.
  (`dentition.permanentView` never collided — there is no permanent preset button.) Labels only: no API, payload, render or FHIR change,
  and every new character already occurred elsewhere in its own locale, so no PDF font needed regenerating.

- **`spec/payload.schema.json` required a periodontal record to carry all four site maps, which the engine's own round-trip output does
  not.** Found by the new `perio` fixture, on its first run: `parseFhirBundle` emits only the parts the bundle expressed, so a tooth with
  one probed site and no recession comes back as `{"perio":{"pd":{"B":2}}}` — and the engine's own published conformance golden therefore
  failed the engine's own published schema. The requirement also contradicted the record's own descriptions, where `gm` says it "defaults
  to 0 for a site that has a `pd` but no `gm`", which can only happen if `gm` may be absent.

  `required` is now `["pd"]` alone. A site is charted once it has a probing depth; everything else about it is omit-when-empty, the same
  convention as `furcation`, `plaque` and the graded indices. `serializeState` still writes all four together, and a complete record
  still validates — what changes is that a minimal one does too. The schema test that asserted the opposite is replaced by one asserting
  what is actually true, including that a record with no depths at all is still refused.

  This is exactly the class of defect the published contract exists to catch, and it stayed invisible for as long as no fixture carried a
  periodontal record.

### Changed

- **`PAYLOAD_VERSION` (`src/state/payload.ts`) is now the single definition of the payload version the engine writes.** It was a literal
  repeated at both serializers (`collectExportPayload`, `getPlanChart`), and the spec would have been a third. The spec now declares the
  constant, and the test asserts the declared value equals the version an actual export emits — so the number cannot drift from reality.

  Internal: the constant is not re-exported from the package entry, so the frozen API-surface golden is byte-identical. Serialized output
  is unchanged, which the untouched roundtrip and FHIR goldens confirm.

- **The numeric case-metadata ranges are now one table, `CASE_META_RANGES` (`src/state/caseMeta.ts`).** Each of the five bounds
  (age, cigarettes/day, teeth lost to periodontitis, max RBL%, HbA1c) was written twice — once in its setter, once in
  `hydrateCaseMeta` — and the published schema would have been a third copy. The HbA1c one-decimal rounding, also duplicated between
  those two call sites, is now `clampHba1c()`. Behaviour is unchanged; the clamping tests pass untouched.

- **`VALID_ICDAS` and `PERIO_RANGES` (`src/state/payload.ts`) are exported.** Both were module-private, so the payload schema would
  have had to restate the ICDAS code set and the pd/gm clinical ranges. Neither is re-exported from the package entry, so the frozen
  API-surface golden stays byte-identical.

- **The four periodontal output vocabularies are now runtime tuples** (`PERIO_DIAGNOSES`/`PERIO_STAGES`/`PERIO_GRADES`/`PERIO_EXTENTS` in
  `src/perioClassification.ts`), with the union types derived FROM them rather than declared beside them. The conformance vectors' own
  coverage check reads those tuples, so it cannot keep passing after a new stage or grade is added while silently no longer covering it.
  Not re-exported from the package entry, so the API-surface golden is byte-identical.

- `ajv` added as a **devDependency** (test-only, for the schema above). It never reaches `dependencies`, and `files` is unchanged, so
  the published package and its install footprint are untouched. The lockfile's own stale `version` field (`2.8.0`) is corrected to
  `2.9.1` in the same refresh.

## [2.9.1] - 2026-12-11

### Fixed

- **Periodontal staging: tooth loss due to periodontitis of 1-4 teeth now gives at least stage III.** The derivation used
  `toothLossPerio` only for stage IV (5 or more teeth), so a case with interdental CAL of 1-4 mm and one to four teeth lost to
  periodontitis was reported as stage I or II. In the 2017 classification (Tonetti, Greenwell & Kornman 2018, Table 3) stages I and II
  have no tooth loss due to periodontitis and stage III has four teeth or fewer. A value of 0, or no value, leaves the stage as before.
  The derived stage in the periodontal sidebar, the summary, the PDF report and the FHIR export changes for such cases; a clinician
  stage override still takes precedence.

- **Japanese and Korean prose ran off the page in the PDF report.** `wrapPlainText` budgeted a fixed number of CHARACTERS per line, with the
  budget calibrated for Latin advance widths, and `drawText` passes no `maxWidth` to `doc.text` — so whatever the wrap emitted was drawn.
  Two things broke it:

  - A full-width glyph advances about twice what a Latin-calibrated budget assumes, so a line that "fits" by character count overruns the
    right margin.
  - Japanese prose carries **no whitespace at all**, so a word-level wrap had nothing to break on. `pdf.disclaimer` in `ja` is 83 characters
    and zero spaces: it came out as ONE line.

  Measured on A4 portrait (210 mm, 15 mm margins, so a 180 mm content box), against the shipped fonts' own glyph advances:

  | | widest line | |
  |---|---|---|
  | `ja` `pdf.disclaimer` (7.5 pt) | 219.6 mm | 24.6 mm off the **paper** |
  | `ja` `pdf.footer.legend` (7 pt) | 242.0 mm | 47.0 mm off the paper |
  | `ko` `pdf.footer.legend` (7 pt) | 197.2 mm | 2.2 mm off the paper |
  | `ko` `pdf.disclaimer` (7.5 pt) | 190.0 mm | 10.0 mm past the content box, still on the paper |
  | `zh`, and every Latin language | ≤ 175 mm | fits |

  The footer is on every report, so **every** Japanese and Korean PDF was affected. Chinese was not: its two strings are short enough to
  fit, which is why the defect arrived with 2.9.0 rather than having been there all along.

  The wrap now measures a width instead of counting characters, and breaks an over-wide token BETWEEN characters, which is how a CJK line
  breaks — honouring kinsoku, so no line opens with closing punctuation. Each of the six call sites keeps its own long-standing
  mm-per-Latin-character calibration, so **Latin wrapping is unchanged**; only full-width characters are costed differently, at one em of
  the current font size. One em is exact for Noto Sans JP and SC (measured: 1000/1000 units) and ~8% generous for Noto Sans KR, whose
  hangul advances 920/1000 — erring wide can only ever break a line early, never push one past the margin.

  Deliberately no `getTextWidth` and no `splitTextToSize`: the fake document the tests inject implements neither, and a wrap that measured
  differently in a test than in production would not be worth testing. `src/__tests__/pdf-cjk-wrap.test.ts` drives the real helpers with the
  real call-site metrics, and asserts over **every string of every locale** that no line can exceed the column it was given.

- **Four more language tests restated the twelve-code list, and so skipped `ja`/`ko` entirely.** 2.9.0 fixed four such tests and reported it
  as if the sweep were complete; it was not. `dx-card.test.tsx`, `case-conditions-i18n.test.ts`,
  `sp6-task4-subcaries-summary-incisal.test.ts` and `sp16-fillings-card.test.ts` all now derive the list from `LANGUAGES`, and three test
  titles in `dx-settings.test.ts` that still said "all 12 languages" while iterating fourteen were corrected. Harmless in effect — the keys
  were in fact present, as the now-widened tests confirm — but the checks were not running.

- **The `e2e` lazy-load guard was blind to the two new chunks.** `LOCALE_CHUNK` in `e2e/languages.spec.ts` listed eleven codes, so a `ja` or
  `ko` chunk pulled into the main path would not have tripped the "no language chunk is fetched before it is asked for" assertion. The same
  hand-written-list failure mode as above, in the one place 2.9.0 did not look.

- **Three documentation figures were wrong.** The Chinese font gap is **82 characters, 80 of them Han ideographs** — recomputed from the
  2.8.0 `notoSC.ts` cmap against today's `zh.ts` (81/79 against the 2.8.0 `zh.ts`). `CHANGELOG.md`, `pdf-font-coverage.test.ts` and
  `CLAUDE.md` all said 84, while the 2.9.0 entry stated 82 eleven lines earlier — the same entry contradicted itself. `README.md` also still
  advertised "a 12-language UI" although its badge, language row and feature list had all moved to fourteen.

### Notes

- Payload version unchanged at **2.22**; no state, render or FHIR-content change. The SVG-fingerprint, roundtrip-golden, API-surface and
  shell-DOM parity fixtures are byte-identical. `src/perioPdf.ts`'s new exports are internal — the module is not reachable from the package
  entry, which the unchanged API-surface golden confirms.

- The FHIR goldens and the published `fhir/` terminology artifacts were regenerated, and differ **only** in the package version string:
  36 files, 71 lines, every one of them `"version": "2.9.0"` → `"2.9.1"`.

- **Still open, deliberately not in this release:** the embedded CJK and Arabic fonts carry no Latin Extended-A, so `ő`, `ű`, `ł` and `ş` have
  no glyph in a `ja`/`ko`/`zh`/`ar` report — a Hungarian or Polish patient name loses characters. `notoJP.ts` also omits halfwidth katakana
  (`U+FF61-FF9F`) while its own header promises complete kana coverage, so a name pasted from a Japanese EMR in halfwidth katakana does not
  render. Both need a wider `BASE` in `tools/fonts/build_fonts.py` **and** a coverage test that checks a patient-name alphabet rather than
  only the locale's own strings — the present test cannot see either gap.

## [2.9.0] - 2026-11-22

### Added

- **Japanese (`ja`) and Korean (`ko`): the thirteenth and fourteenth UI languages.** Both carry the full key set — all 1017 keys, checked
  against Hungarian, the authoritative source — with the clinical terminology taken from Japanese Society of Conservative Dentistry /
  Japanese Society of Periodontology and Korean Academy of Conservative Dentistry / Korean Academy of Periodontology usage. The 2017
  periodontal classification keeps its international stage/grade wording in both, as the Japanese and Korean literature does. Like every
  language but English, each is its own lazy chunk; `language.ja` / `language.ko` were added to the other twelve locales so every language
  can name them, and both appear in the topbar menu and in Settings. Neither has had a native-speaker review yet — the READMEs say so,
  alongside AR/ZH/FR.

- **Two embedded PDF fonts, `src/fonts/notoJP.ts` and `src/fonts/notoKR.ts`.** The report embeds one subset font per script, so a PDF export
  works offline; the existing Chinese subset contains no kana and no hangul, so neither language could have rendered. The coverage of each
  new subset is a measured trade-off, not a default:

  | | coverage | size |
  |---|---|---|
  | `notoJP.ts` | every kana + the kanji in the `ja` strings | 284 KB |
  | `notoKR.ts` | **all 11,172** precomposed hangul syllables + jamo | 3.2 MB |

  Japanese has a phonetic fallback — any name can be written in kana — so complete kana matters more than complete kanji; all 20,992 CJK
  ideographs measured 5.65 MB, twenty times the file for the same fixed report labels. Korean has no fallback: a PDF performs no OpenType
  composition here, so a hangul syllable is one glyph, and a syllable missing from the subset cannot be drawn at all. The UI uses 429 of
  them; a patient's name uses whichever it likes, and a dental report naming the patient in empty boxes is not a report. Both are lazy
  chunks, loaded only when a PDF is exported in that language — the trade-off the measured tooth anatomy already makes at 3.8 MB.

- **`tools/fonts/build_fonts.py`: the embedded fonts are generated, not hand-made.** It reads the codepoints each locale actually uses
  straight from `src/i18n/locales/<lang>.ts`, instances the Noto variable font to wght=400, subsets, and writes the base64 module. The
  previous fonts had no generator, which is how both defects below went unnoticed. Follows `tools/toothgen`'s rule: change the script and
  re-run; never hand-edit a generated file.

- **`src/__tests__/pdf-font-coverage.test.ts`: does the PDF actually render, or does it render boxes?** It parses the base64 each font module
  ships, walks its `cmap` (formats 4 and 12, computing glyph ids so a range mapped to `.notdef` is never counted as covered), and compares
  that against the locale the font serves. Both defects below fail it; restoring the 2.8.0 Chinese font fails it on 82 named characters and
  on the `fvar` table at once.

### Fixed

- **Chinese PDF text rendered hairline Thin.** The Chinese subset was cut from a variable font without instancing it, so `fvar`/`gvar`
  survived into the embedded TTF — and that font's `fvar` default is `wght=100`. jsPDF has no variable-font support: it renders the default
  instance. Every Chinese PDF has been Thin. Instancing to `wght=400` fixes the weight and, with the variation tables gone, makes the file
  **40% smaller** (489 KB → 296 KB).

- **The Chinese PDF font was missing 82 characters the Chinese UI displays, 80 of them Han ideographs.** It was generated before the case-diagnoses strings existed and
  never regenerated, so 唾 (saliva), 腺 (gland), 瘘 (fistula), 颞 (temporal) and the rest came out as missing glyphs. Regenerating from the
  locale closed the gap; the new test is what will keep it closed.

- **Three language tests restated the language list instead of reading it.** `translations.test.ts`, `tour.test.ts`, `dx-settings.test.ts` and
  the `i18n-lazy-load` code-splitting guard each carried a hand-written list of twelve codes, so a new language could be wired into
  `LANGUAGES`, `loader.ts`, `translations.ts` and both pickers and still have none of its 1000+ keys checked — the suite would stay green and
  say nothing. All four now derive the list from `LANGUAGES`, and the two that asserted `toHaveLength(12)` compare against the registry.

- **Arabic bold text was never bold.** `notoArabic.ts` embeds two faces, and `AR_BOLD_B64` was a variable subset whose `fvar` default — and
  `OS/2` weight class — was `400`. jsPDF renders the default instance, so every "bold" Arabic run in a PDF came out at regular weight. Pinned
  to `wght=700`, which also dropped the module another 25% (378 KB → 283 KB).

  Found by widening the new test rather than by reading: its first version looked up one base64 constant per module and so only ever checked
  the Regular face. It now walks **every** embedded face, and additionally asserts that a face named bold reports a weight of at least 600 —
  the property that was actually wrong.

### Changed

- **`notoArabic.ts`'s Regular face is now static too**, with its coverage verified unchanged. For that face this is **not** a rendering fix:
  unlike the Chinese font, its `fvar` default was already `wght=400`, so regular Arabic was never hairline. Every embedded face is now static,
  which is what the new test requires — a font whose variable default happens to be right today is one edit away from not being.

### Notes

- Payload version unchanged at **2.22**; no state, render or FHIR-content change. The SVG-fingerprint, roundtrip-golden, API-surface and
  shell-DOM parity fixtures are byte-identical.

- The FHIR goldens and the published `fhir/` terminology artifacts were regenerated, and differ **only** in the package version string:
  36 files, 71 lines, every one of them `"version": "2.8.0"` → `"2.9.0"`.

## [2.8.0] - 2026-10-28

### Added

- **`setToothTemplateOverrides()` / `<OdontogramProvider toothTemplates>`: a host can draw its own teeth.** The overrides are keyed per anatomy
  profile (`{ classic: {...}, measured: {...} }`), because a template number is a different drawing in each, and each profile has four maps:
  `templates`, `templatesOccl` and, for a profile that draws milk teeth as their own artwork (`measured`), `primaryTemplates` and
  `primaryTemplatesOccl`. They survive a change of profile: switching back and forth never loses or leaks one.

  A template is untrusted markup that ends up in the live DOM, so it is vetted first (`anatomy/templateOverrides.ts`): a single `<svg>` root,
  DOMPurify with the SVG profile and the script-capable elements forbidden, **rejected rather than silently cleaned** when DOMPurify has to
  remove anything, no reference that leaves the document (`href` only to `#id`; no `url(` or `@import` in a `<style>` or a `style`
  attribute), and every layer id of the factory template it replaces (the engine toggles layers by id; the classic profile's milk-tooth
  layers are among them). A refused template is listed by `getToothTemplateRejections()` and the factory one stays: the chart is never left
  without a tooth. With nothing supplied `activeAnatomyProfile()` returns exactly the same object as before.

- **`--odon-implant-fill`: a flat colour for the implant fixture, beside the tint**
  ([#40](https://github.com/ZoliQua/React-Advanced-Odontogram/issues/40), asked for by @jsampedroc). The tint shifts the fixture's ~58
  shading greys together and keeps the metal look; a host whose clinical palette is flat wants the opposite, and reported that reaching it
  through the tint would take a `url(#…)` filter whose definition the exported SVG then has to carry. The new token sets the fill of every
  shape in the fixture in one step, so that host can drop its `!important` override. The two compose: the fill flattens, the filter shifts.
  Only `fill` is affected, so the occlusal screw-hole rims keep their outline, and the peri-implant bone-loss overlay is untouched for the
  same reason the tint leaves it alone.

  **Unset, nothing changes**: each of the 1954 shapes falls back to the grey it is drawn in, not to a shared default — so the fixture still
  renders exactly as before, shading and all. That needed a third kind of generator rule. `palette.RULES` map one known literal to one
  token, `palette.ENSURE` insert a declaration that was never there, and the new `palette.SELF` rewrite *every* literal on a layer to one
  token with that literal as its own fallback. A token of that kind has no single default to state, so it carries a sentinel in the table
  and `palette.css()` refuses to render it rather than silently flattening the artwork at generation time.

- **`--odon-tooth-outline-width` / `themeConfig.tooth.outlineWidth`: the tooth contour's width is themable**
  ([#39](https://github.com/ZoliQua/React-Advanced-Odontogram/issues/39), asked for by @jsampedroc). The drawings declared no
  `stroke-width` at all and therefore stroked at the SVG initial value; the token carries `1` as its fallback, so an unset chart is
  unchanged.

  It rides **every layer that is the tooth's own silhouette** — the natural and deciduous crowns, the root remnant, the prepared crown
  (including its two-view `-outer`/`-inner` pair), the tooth under the gum, all seven fracture states, and the occlusal projection
  (`background-cusp`, `background-cusp1`). Those are separate drawings of one contour, so a token on the crown alone would have made the
  outline snap back to `1` the moment a tooth was charted as a radix or a fracture — or left the occlusal row of the chart at a hairline
  beside the side views it sits next to. Only the occlusal grooves (`fissure`, `fissure1`) are deliberately left at a fixed width.

  `palette.ENSURE` rules now also name the **element types** they may land on. `stroke-width` is an inherited property and `tooth-base` is a
  painted `<path>` in the side drawings but a wrapping `<g>` in the occlusal ones — on the group the declaration would have flowed down into
  the fissures and cusps it is explicitly not meant to touch.

- **`--odon-implant-tint`: the implant fixture can be tinted toward a host's palette** ([#40](https://github.com/ZoliQua/React-Advanced-Odontogram/issues/40),
  asked for by @jsampedroc). The fixture's drawing carries ~65 near-identical metal greys that encode a light source, which is why it is
  deliberately excluded from the colour-token table — setting those greys one by one flattens the shading instead of retheming it. The
  fixture's group now carries `filter: var(--odon-implant-tint, none)`, so one filter moves every grey together and keeps the relationships
  between them intact. Set it through `themeConfig.tokens`; it needs no new API. The peri-implant bone-loss overlay is **not** affected: it is
  a sibling of the filtered group, not a child, so a cosmetic setting cannot shift a clinical signal — pinned by a test on the tree, not on
  the markup.

  The generator gained the mechanism this needed. `palette.RULES` rewrite a literal the artwork already carries; the new `palette.ENSURE`
  inserts a declaration it never had, creating the `style` attribute where there is none, matched on the exact layer path so an anonymous
  child cannot inherit a copy. Parity-safe: the render fingerprint covers `{id, opacity, cls}`, not style, and an unset token resolves to its
  own fallback, so an unthemed export is byte-identical to one produced before the hook existed.

### Changed

- **`engines.node` is `>=20.19.0`** (was `>=18`). Node 18 reached end-of-life on 2025-04-30 and the build toolchain had already moved past
  it: Vite 7 requires `^20.19.0 || >=22.12.0`. The new floor states what the package actually builds against rather than a version nobody
  supports. Nothing in the library's runtime changed — it is a browser component; Node matters only to whatever bundles it.

### Fixed

- **The `language` prop reached the periodontal chart too late, so its labels rendered in English** ([#38](https://github.com/ZoliQua/React-Advanced-Odontogram/issues/38),
  reported by @jsampedroc). Not a translation gap: an ordering one. React runs child effects before the parent's, and the periodontal chart
  builds its DOM imperatively in a passive effect, resolving labels through the module-level `t()` — which reads the *global* language. The
  provider set that global language in a passive effect of its own, so it landed after the labels had already been built against the English
  fallback, and nothing rebuilt them. `useI18n` sets the language in a layout effect now, which React runs before any passive effect. Affected
  every non-English language under `<OdontogramProvider language="…">`.

- **Changing the UI language after mount left the periodontal chart in the old one.** The same defect from the other side, found while
  verifying the one above: the chart's grid is built once, no effect in it depends on the language, and a language switch does not go through
  `notifyStateChange()`, so nothing ever rebuilt the labels. The grid effect now treats the language exactly as it already treats
  row visibility — part of the signature it compares, with a matching `onI18nChange` subscription that rebuilds the grid when it differs.

- **A language switch no longer costs the clinician their place in the periodontal chart.** Rebuilding the grid replaces every control, so
  whatever was focused became a detached node. The first fix above shipped with that as a stated trade-off, on the assumption that the
  language is switched from the Settings modal, which holds focus at the time — a guess about the host's UI, and @jsampedroc reported that
  theirs puts the toggle in the app header, where a clinician can be part-way through a perio cell when it is used.

  The rebuild now puts focus back on the same control, found by its id. Only when focus was inside the grid to begin with: a rebuild
  triggered from a settings dialog must not pull focus out of that dialog and into the chart behind it. The row-label info buttons were the
  one kind of control in the grid built without an id, so they gained one; a test pins that every focusable control in the grid has a unique
  locator, since without one the restore silently degrades to the old behaviour instead of failing visibly.

## [2.7.0] - 2026-10-18

> 2.6.0 was prepared but never published — no tag, no npm release. Everything
> its section lists ships here for the first time, which is why npm goes
> straight from 2.5.0 to 2.7.0.

### Security

- **The two runtime dependencies are on their patched versions.** `dompurify`'s
  floor moves to `^3.4.16` (two DOM-XSS advisories in `IN_PLACE` sanitization
  at `<=3.4.15`) and the lockfile takes `fflate` 0.8.3 through jsPDF (an
  infinite loop on a malformed ZIP64 archive). Both are advisories against code
  paths the engine does not call, but they travel with the package, so they are
  not ours to leave in place. `npm audit --omit=dev` is clean.

### Added

- **The measured teeth have a dentin core.** The drawings carried one silhouette
  per tooth — crown and root in a single shape, no inner structure — so there
  was nothing to colour between the outline and the pulp. `tools/toothgen`
  derives a core now: the finished silhouette inset by the enamel thickness
  over the crown (2.0 mm at the cusp tip, tapering to a knife edge at the
  cervical line) and by a cementum hairline along the root. A multi-rooted
  tooth splits into one lobe per root at the furcation with no case
  distinction, because the construction follows the contour rather than a
  description of it.

  `themeConfig.tooth.dentin` colours it. Its default is the only one in the
  table that is another token (`var(--odon-tooth-body, …)`), which is what
  keeps this additive: unset, the core takes the crown's colour and the
  boundary cannot be seen, and setting `tooth.body` alone carries the core with
  it rather than exposing a boundary nobody asked about. Dark mode declares no
  value for the same reason — light mode has no visible boundary either, so the
  core simply follows the darkened crown.

  Three silhouettes carry a core: the intact tooth, the prepared crown (ground
  away, so what is left of it IS dentin up to the rim) and the retained root.
  The classic profile and the occlusal views have none — the schematic drawings
  have no boundary, and nothing of the dentin shows from above. The measured
  assets grow 3.4%.

  Caries depth is NOT yet drawn against the boundary. Clipping a lesion to the
  enamel shell was tried and rejected: the lesion artwork is 3.1–5.0 mm across
  against a 2.0 mm shell, so a shallow lesion came out as a black crescent
  along the crown's edge rather than a shallow lesion. An enamel-only lesion
  needs its own shape, which is new artwork rather than a new token. Depth
  continues to read as the opacity tier it has been.

### Fixed

- **Dark mode left every occlusal crown glaring.** The side views darkened; the
  occlusal tiles kept a near-white `#f0eff0` field at **15.57:1** against the
  dark page, where the side crown sits at 1.36:1 — the exact glare the dark
  palette was written to remove.

  The cause was a blind spot in the tokenizer rather than a missing value: a
  gradient stop carries its colour as a presentation ATTRIBUTE
  (`stop-color="…"`), and the pass only rewrote `fill` / `stroke` inside
  `style` declarations, so it walked past 4,469 of them. The occlusal crown
  field and its cusps are painted by exactly those. `--odon-tooth-occlusal-light`
  and `--odon-tooth-occlusal-shade` now cover them, with dark values derived
  the same way as the rest (1.04 and 1.22 against the crown, as in light mode),
  and a browser test measures the painted stop so this cannot come back.
  Reported by a host integrator on issue #28.

- **Caries keeps its polarity in dark mode.** The first dark palette inverted
  the lesion to a near-white fill, reasoning that a dark lesion disappears into
  a dark crown. The measurement behind it is real — a near-black lesion can
  only reach 1.45:1 against the dark crown, against 16.01:1 in light mode — but
  a clinician reads "caries = dark" before any contrast ratio, and a white blob
  is a different glyph. The fill stays dark; the outline flips to light instead
  and carries the shape at 10.27:1 against the crown and 14.93:1 against the
  lesion. Raised by the same report.

- **`PerioSidebar` and `CaseDiagnosesModal` are exported.** Every other surface
  and control card became importable in the composable-UI work; these two were
  reachable only through a deep path into the package, so a host replacing the
  shell could not render the perio sidebar or the case-diagnoses dialog.

- **A themed export could paint a nested token black.** `flattenThemeTokens`
  ended its fallback at the first `)`, so a token whose default is another
  token — `--odon-tooth-dentin` is the first — survived into the exported file
  as a `var()` reference. An export is rendered in an isolated document where
  no `--odon-*` is defined, so that reference resolved to nothing and the fill
  fell back to the SVG initial value: black, with no error raised anywhere. The
  closing paren is now found by counting, fallbacks resolve recursively, and
  markup that cannot be parsed is left alone instead of mangled. The function
  is public, so it also stopped assuming the markup is ours: `var( --odon-x,
  … )` resolves despite the whitespace, and a token nested inside a host's own
  `var()` is resolved without disturbing the wrapper.

- **The tooth drawings are themable.** `themeConfig` gains a `tooth` group —
  `body`, `outline`, `highlight`, `milktoothBody`, `cusp`, `groove`,
  `pulpHealthy`, `pulpInflamed`, `gum`, `bone`, `caries`, `wear`, `calculus`
  and the two outline colours — plus a `tokens` map for any palette token by
  name (the per-material restoration colours, the e.max and metal-ceramic
  gradient stops). Keys outside the `--odon-` prefix are ignored, so a config
  can never reach an unrelated custom property.

  The artwork now paints through CSS custom properties with the colour it is
  drawn in as the fallback (`fill: var(--odon-tooth-body, #ebebeb)`), so this
  is additive by construction: **set nothing and nothing changes** — all 46
  installed assets are rendering-identical to the previous release, and every
  parity golden is byte-identical. 2382 declarations across 64 tokens.

  Both anatomy profiles follow one setting, even where they are drawn in
  different shades of the same material — the classic set paints composite
  `#feffbf` against the measured set's `#2f7a4d`, zircon `#feffbf` against
  `#cfe3ee`, gold `#ece614` against `#e0a80d`. The rules key on the layer, not
  the colour, so unset each keeps its own look and set they finally agree.

  33 of the tokens are not new: every restoration and filling MATERIAL has
  carried one since the measured set landed. They were undocumented and
  unreachable — no config field, no mention in any README. They are now part of
  the published table.

  The canonical token table is `tools/toothgen/palette.py`, applied to the
  hand-drawn sources by `tools/toothgen/tokenize.py`; the generated templates
  inherit it, since `build.py` copies style attributes verbatim. The
  photorealistic implant fixture and parapulpal pin are deliberately left
  literal: their ~85 near-identical greys encode a light source, not a clinical
  surface, and recolouring them one by one would destroy the shading.

  Exports resolve the tokens before the markup leaves the page
  (`flattenThemeTokens`). A standalone SVG is rendered in an isolated context
  where the host's variables do not reach it, so without this a themed chart
  would have silently exported in the stock colours. An unthemed export
  flattens to exactly the previous bytes.

- **Dark mode repaints the tooth artwork, not just the chrome.** Until now the
  `.dark` theme restyled the interface around a chart whose crowns still
  glared at ~15:1 against the dark page. A default dark palette now redeclares
  the tokens that carry large light fields.

  The values were measured, not eyeballed. The guiding number is a surprising
  one: in LIGHT mode the crown sits at only **1.10:1** against the page — a
  tooth is read from its outline and internal structure, not from contrast
  with the background — so the dark palette reproduces that relationship
  (1.36:1) instead of dimming a light crown. Caries flips polarity for the
  same reason: near-black on a light crown would disappear into a dark one, so
  it becomes light-on-dark and keeps a 10.5:1 separation.

  Three outlines deliberately do not match their light-mode ratios: flipped to
  light-on-dark, their 16-18:1 is unreachable, because pure white against the
  dark enamel tops out at 13.1:1. They sit near that ceiling instead.

  Clinical SIGNAL colours are untouched — the materials, inflamed pulp,
  calculus, fracture, leakage, mobility, the plan markers, the endo and ortho
  colours. They are saturated hues chosen to be recognised at a glance, they
  read on either background, and shifting them risks changing what a clinician
  thinks they are seeing.

  A host's `themeConfig` still wins: it sets the property on the chart element,
  which is nearer than the rule on `<html>`. Light mode is untouched, and every
  parity golden is byte-identical.

- **`themeConfig.selection`.** The tooth-selection highlight is an interaction
  state, not artwork — the chart draws it around a tile — and it already had
  `setSelectionColor()` / `setSelectionBorderStyle()` plus provider props. It
  is now also reachable from `themeConfig`, where a host setting up a palette
  looks for it, instead of requiring a second API. Applied through the same
  session setters, so it is not a CSS custom property; the dedicated props
  stay the more specific control and win when both are given.

### Changed

- **`--odon-tooth-enamel` is now `--odon-tooth-body`** (and
  `--odon-milktooth-enamel` → `--odon-milktooth-body`; the config fields are
  `tooth.body` / `tooth.milktoothBody`). The token never painted enamel: it
  paints the tooth's whole silhouette, **crown and root** — the perio chart
  extracts the root from that very layer — and the root is cementum and
  dentin, not enamel.

  The name was flagged by the first person to use the API, who asked for
  "enamel" and "dentin" as separate controls. There is no dentin layer to
  control: the drawings are one body shape plus a sheen and the pulp. A name
  that implies a distinction the artwork does not make is worse than a plain
  one, so it changed before the tokens were in a release. Rendering is
  unaffected — all 46 assets are byte-identical once tokens are flattened.


- **`THIRD-PARTY-NOTICES.md`, and it ships with the package.** Prompted by
  [#28](https://github.com/ZoliQua/React-Advanced-Odontogram/issues/28), which
  asked whether the MIT license covers the tooth drawings for commercial use.
  It does — they are original work, and every SVG has said so in its own file
  header all along. The notices file now states that explicitly, records where
  the measured templates' geometry comes from (generated over this
  repository's own donor drawings; the cited anatomy figures are the source of
  *measurements*, not of artwork), and inventories the components that are
  genuinely under other terms: the embedded PDF font subsets — Roboto
  (Apache-2.0), Noto Naskh Arabic and Noto Sans SC (SIL OFL 1.1, full text
  included) — plus jsPDF (MIT) and DOMPurify (MPL-2.0 or Apache-2.0).

  `package.json`'s `files` was `["dist"]`, so a notices file would never have
  reached an npm consumer; it is now listed explicitly and appears in
  `npm pack`. The root README and all twelve translated READMEs point to it.


- **The measured anatomy now draws every position from its own template, and
  the generator that produces it lives in the repository.** The measured set
  grew from nine templates to sixteen — one per clinically distinct position,
  the maxillary right and mandibular left quadrants, with every other tooth
  mirrored across the midline and never between arches. The second and third
  molars no longer borrow the first molar's artwork: each carries its own crown
  outline and root count, and each posterior position has its own occlusal tile
  (ten, up from four). The measured grid in `src/index.css` widened to match,
  so the interdental papilla still lands on the joint at every position.

  The templates are no longer opaque committed artwork. `tools/toothgen` (Python
  standard library only) regenerates the whole set from six hand-drawn sources,
  and the committed files are byte-for-byte what it emits, checked by the
  generator's own suite: `verify.py` (clinical and overlay registration, plus
  the grid-column agreement with `src/index.css`), `check_roundtrip.py` (10,157
  paths, worst deviation 0.021 against a 0.05 tolerance) and 27 pytest cases.

  Each generated template now publishes its measured registration points as
  root `data-*` attributes (`data-cej-y`, `data-implant-platform-y`, crown and
  cervical extents, bridge anchors), and the profile DERIVES the perio-chart
  baseline anchors from them instead of restating them as literals — so
  regenerating the artwork can no longer leave the CEJ baseline behind on the
  previous geometry, which used to fail silently.

  Opt-in as before: the measured artwork is its own chunk, fetched only when you
  switch to it (now ~2.3 MB, from ~1.1 MB), and the classic default is untouched
  — every parity golden is byte-identical.

  The expanded specification, the registration metadata and the verification
  suite were ported from [@Ditherys](https://github.com/Ditherys)'s fork.

- **A milk tooth is drawn as a milk tooth.** The measured profile now carries
  the deciduous set the generator emits (51-55, 71-75) and renders a tooth
  charted as `milktooth` from its own deciduous template, rather than from a
  layer inside the permanent drawing. These are genuinely deciduous shapes, not
  the permanent ones relabelled — template 51 is 66.3 units tall against 11's
  80.3 — and they cover exactly the positions the engine allows a milk tooth
  on (1-5; positions 6-8 stay blocked and keep their single drawing).

  Both drawings live in the same tile and exactly one is displayed, so
  switching a tooth to or from `milktooth` flips artwork without rebuilding the
  tile: its selection, focus, listeners and registry entries all survive.
  Both are painted from the same state, so the flip never shows a stale tooth.

  The perio chart makes the same choice, so the two views cannot disagree about
  a milk tooth. Its column widths follow the artwork in use, because a
  deciduous molar is WIDER than the premolar position it occupies (template 74
  is 42.9 units against 34's 39.8) — a column sized from the permanent template
  would have let a milk tooth overlap its neighbour, and the curve, the mm
  overlays and the number columns all ride those same columns.

  The classic profile has no deciduous set and is unchanged in every respect:
  one root per tile, no variant attribute, every parity golden byte-identical.
  The measured chunk is now ~3.6 MB (679 kB gzipped), still fetched only when
  the measured profile is selected.

## [2.6.0] - 2026-09-14

### Changed

- **Quality pass: the reference documents itself, and the `any`s are gone or
  justified.** The generated API reference had 41 warnings; it now has none.
  Doc comments that linked to internal symbols are plain code spans — a link to
  something the reference does not contain was never a link — and every type a
  public signature already exposes is exported so it can be named: `CaseMeta`,
  `PlainPerio`, `PerioSitePatch`, `FinalPerioClassification`, `SettingsTab`,
  `TabContext`, `TFn`, `TranslateFn`, `RGB`, `Params`, `UseI18nOptions`. Types
  only — the runtime API surface is unchanged.

  Of the 13 `any`s in the source, 12 are gone: the PDF document interface takes
  the option bags it actually receives, and the registry's flag activation takes
  DOM nodes rather than anything at all. The one that remains is the engine-wide
  alias for the live, untyped per-tooth state — now named and documented at its
  definition, instead of being repeated silently in five modules.

  Also from the code review's low-severity list: the FHIR importer's diagnosis
  catalog is the engine's own set rather than a copy kept in step by a drift
  test, and it shares the six probing sites too; the finding-types ValueSet
  selects its concepts by identity instead of by matching the wording of their
  definitions (a reword used to drop concepts silently); and the code-split
  guard no longer exempts type-only imports, having inspected only the first
  matching line. The published FHIR package and every parity golden are
  byte-identical.

- **The project is now React Advanced Odontogram — repository included.** The
  GitHub repository moved from `ZoliQua/React-Odontogram-Modul` to
  [`ZoliQua/React-Advanced-Odontogram`](https://github.com/ZoliQua/React-Advanced-Odontogram)
  (GitHub redirects the old address), the live demo to
  <https://react-advanced-odontogram.vercel.app/>, and the API documentation to
  <https://zoliqua.github.io/React-Advanced-Odontogram/> — the old documentation
  address is **not** redirected. The npm package name is unchanged
  (`react-advanced-odontogram`).

  **The FHIR canonical URLs moved with the repository.** Every local code is now
  exported under `https://github.com/ZoliQua/React-Advanced-Odontogram/fhir/CodeSystem/odontogram`,
  and the bundle entries' `fullUrl`s, the ValueSets and the FHIR package use the
  new base. A bundle exported by an earlier version — with the old
  `…/React-Odontogram-Modul/…` canonical — still imports exactly as before: the
  importer accepts both. An external system that keyed our local codes to the
  old canonical URL needs to map it to the new one.

- **The measured tooth anatomy is now loaded on demand — and `setToothAnatomy()`
  is async.** The measured ("candidate anatomy") artwork is ~1.1 MB of inlined
  SVG for an opt-in profile, and it was in the main bundle whether you used it
  or not. It now lives in its own module (`anatomy/measured`), pulled in by a
  dynamic import the first time the profile is selected: the main chunk drops
  from about 2.96 MB to 1.82 MB (-39%), and an app that stays on the classic
  anatomy never downloads the rest.

  The one API consequence: **`setToothAnatomy(v)` returns a `Promise<void>`**
  instead of `void`, because it resolves the artwork *before* flipping the
  profile flag — that is what keeps `activeAnatomyProfile()` synchronous for
  every render path. **The setter rebuilds the grid itself** once the profile is
  in place, so the pre-2.7.0 idiom keeps working unchanged and un-awaited:

  ```ts
  setToothAnatomy("measured");   // the chart follows on its own
  await setToothAnatomy("measured");   // …await only if your NEXT line depends on it
  ```

  Await it when the following statement reads the new artwork; otherwise a bare
  call is enough, and it never rejects (see *Fixed* below).

- **The UI languages are loaded on demand.** All twelve languages used to ship
  in one 770 KB module that every app paid for, whichever language it showed.
  Each language is now its own file (`src/i18n/locales/<code>.ts`); English —
  the fallback, and the language the UI starts in — is the only one in the main
  bundle, and every other is a separate chunk fetched the first time it is
  selected. The main chunk is down to 1.15 MB from 1.78 MB (−36%; 331 KB
  gzipped, from 508).

  Nothing changes in the API, and nothing flashes: `<OdontogramShell
  language="hu">` holds its first render until Hungarian has arrived, so the
  chart is never painted in English first, and a switch while running keeps the
  current language on screen until the new one is in — the chart is not
  remounted. A language that fails to load is reported on the console and the
  current one stays.

### Added

- **The treatment plan is exported as FHIR (DX-11).** The FHIR export was
  status-only — what the mouth IS. The plan chart, the same mouth as it will be
  after treatment, had no FHIR representation at all, so the half of the record
  a receiving system most wants never left the engine. Each tooth axis whose
  planned value differs from the status value is now a `ServiceRequest` with
  `intent: "plan"`, carrying the tooth as `bodySite` and a readable note of what
  changes.

  Two deliberate limits. The code is the intended clinical STATE — the engine's
  own axis-value concept, exactly the coding the status export already emits for
  that value — not a procedure nomenclature: CDT is proprietary and US-only,
  SNOMED's procedure hierarchy is unmapped here, and an invented procedure code
  would be worse than an honest state code. **No new codes: the CodeSystem is
  unchanged.** And only INTERVENTIONS are emitted (`PLAN_SERVICE_AXES`): a plan
  can also differ on a diagnosis or a measurement — the pulp normal again after
  endodontic treatment, a shallower pocket — but those are expected outcomes,
  and a `ServiceRequest` asking for "pulp: normal" would be nonsense.

  It rides on the payload: `exportFhir()` emits it whenever the plan chart
  exists and differs, which is exactly when the JSON export already carries its
  `plan` key. A status-only export is byte-identical to before. FHIR import
  still ignores the plan — it comes back through the JSON payload.

- **`compareExams(before, after)` — the same mouth, charted twice.** The engine
  could diff the two charts of ONE exam (`getPlanChanges()`: status vs plan,
  what the clinician intends to change), but not one chart across two exams,
  which is the question a recall appointment actually asks. A host keeping a
  timeline of exports held both payloads and could only diff them by hand.

  It returns three things: the axis-level changes in exactly the shape and with
  the labels `getPlanChanges()` already uses (the diff loop is now shared, so
  they cannot drift apart); the periodontal measurements, where the change is
  numeric rather than a label — per-site probing depth and attachment level,
  plus the sites that moved by at least `PROGRESSION_MM` (2 mm, the threshold
  the literature uses for real attachment loss rather than probing noise) and
  the whole-mouth figures of each exam; and each exam's 2017 classification
  with the clinician's own overrides applied, so a stage or grade that moved is
  visible. The periodontal half is a pure module of its own
  (`comparePerioExams`), usable without the engine.

  Pure and read-only — it never touches the live charts, so it can be called
  mid-session, and each payload is hydrated under its own version rule, so an
  old export compares faithfully.

- **The chart display settings are readable, settable and notifying (#27).**
  Five Settings-modal values were React state private to the provider, so a host
  persisting the doctor's preferences could neither read them after a change nor
  restore them on the next mount — they silently reset on every reload. They now
  live in `src/state/displaySettings.ts` with a getter and a notifying setter
  each, exactly like `perioViewMode`: `screenToothSpacing`,
  `screenToothNumberSize`, `selectionColor` (`#rrggbb`, sanitized),
  `selectionBorderStyle` and the tooth-information panel
  (`getToothInfoVisible()` / `setToothInfoVisible()`). All five are also
  controlled props on `OdontogramShell` / `OdontogramProvider`, defined-gated
  like the fillings props, and `getNumberingSystem()` joins them so the
  numbering can be persisted too. Defaults are unchanged, so the rendered chart
  is byte-identical. Contributed by
  [@odontodev](https://github.com/odontodev).

- **`getSelectedTeeth()` — read the multi-tooth selection.** A host could clear
  the selection but never ask what it was; only the single active tooth was
  readable. It returns the selected FDI numbers in the order they were added to
  the selection, as a fresh array, and every selection change already fires
  `onStateChange`, so a host can follow it from its listener. Contributed in a
  downstream fork by [@sofia-cluadette](https://github.com/sofia-cluadette).

- **Data-driven ICD code specificity (DX-8).** The exported codes now follow
  the chart data instead of staying flat per diagnosis. Caries: the radiographic
  depth (E1/E2 → enamel, D1–D3 → dentine), or the ICDAS severity as a fallback
  (1–3 → enamel, 4–6 → dentine), refines WHO `K02` to `K02.0` Caries limited to
  enamel / `K02.1` Caries of dentine (BNO-10 shows the NEAK titles), and ICD-10-CM
  `K02.9` to `K02.51/.52` (pit-and-fissure = occlusal) or `K02.61/.62` (smooth
  surfaces) by surface × depth; one Condition per tooth carrying the deepest
  involvement. Chronic periodontitis: the 2017 stage (I/II/III–IV → slight/
  moderate/severe) and extent (localized incl. molar-incisor / generalized)
  refine ICD-10-CM `K05.30` to `K05.311`–`K05.329`; WHO and BNO-10 keep `K05.3`
  (no subcodes there). The Diagnoses card, tooltip and summary show the refined
  code, the importer maps refined subcodes back to their key, Condition ids and
  the SNOMED base concepts are unchanged. No payload change (2.22). Titles are
  verbatim from icd.who.int (2019), the NLM ICD-10-CM tables and the NEAK
  BNO-10 törzs.
- **FHIR import: periodontal round-trip and external-bundle tolerance (DX-9).**
  The importer now reads the LOINC 74029-0 periodontal panels back into each
  tooth's perio record — probing depth, gingival margin (reconstructed from CAL,
  so negative/pseudopocket values survive), BOP, furcation, O'Leary plaque, the
  PI/GI and implant mPI/mBI indices and keratinized-gingiva width — plus the
  smoking-status and HbA1c evidence Observations into the case block; perio data
  therefore round-trips through FHIR, not only JSON (suppuration is not exported
  and stays JSON-only). Conditions are recognised beyond our own ids and WHO
  codes: an ICD-10-CM-coded Bundle (including the refined K02.5x/6x codes) and
  SNOMED-coded tooth Conditions map back to their diagnosis keys. Import-only
  change: export, payload (2.22) and every golden are unchanged.
- **SNOMED CT slots filled for the whole diagnosis catalog.** 48 of the 50
  previously unset slots now carry a SNOMED CT International concept — every
  tooth-level key (e.g. chronic periodontitis 5689008, symptomatic / asymptomatic
  periapical periodontitis 718053009 / 718052004, osteitis condensans 55413008,
  dental calculus 17552000, abrasion of tooth 47222000, acquired absence of
  single tooth 109674000) and 26 of the 28 case-level keys (e.g. TMJ disorder
  41888000, sialolithiasis 28826002, recurrent aphthous stomatitis 722781002,
  ulcerative stomatitis 450005 for oral mucositis, leukoplakia of oral mucosa
  414603003). Each concept was picked from a CSIRO Ontoserver search and verified
  by `$lookup` to be active, in the International core module and carrying the
  expected FSN; the suite re-checks the Verhoeff check digit and the
  International partition of every id. Two keys stay deliberately unset because
  no International umbrella concept exists: jaw-size anomaly (K07.0) and
  dentofacial functional abnormalities (K07.5). The SNOMED overlay remains
  opt-in (Settings → General), so default exports and every golden are unchanged.
- **Typed `case` payload block.** `OdontogramExportPayload.case` now declares
  `caseConditions`, removing the last untyped casts on the export/import path.
- **ValueSets and a loadable FHIR package.** The repository's `fhir/` folder is
  now a FHIR NPM package (`package.json` + `.index.json`, name
  `react-advanced-odontogram.fhir`, FHIR 4.0.1) holding the CodeSystem plus
  generated ValueSets: one explicit ValueSet per clinical-axis value group (the
  bare value codes are shared across groups, so each group lists its own codes
  with the display that group uses), a finding-type ValueSet (every
  `Observation.code` the export emits) and an intensional all-codes ValueSet.
  Load it into a validator with `-ig ./fhir`. `npm run fhir:codesystem`
  regenerates every file; tests keep them in step with the code and prove each
  ValueSet concept is a CodeSystem concept with a matching display.

### Fixed

- **Three mutations never reached `onStateChange` (#26).** A host persisting the
  doctor's preferences or the chart saw none of them until the next unrelated
  edit. The session-setting setters (`setNotesEnabled`, `setIcdasEnabled`,
  `setCariesDepthEnabled`, `setSecondaryCariesMode`, `setRootCariesMode`,
  `setRadiographicDepthMode`, `setWearDetailLevel`,
  `setDiscolorationDetailLevel`, `setNumberingSystem`) now follow the convention
  the fillings setters already used — early-return when unchanged, notify on a
  real change. The note editor's save and delete write `state.note`, which is
  part of the export payload, and now notify (re-saving the same text or
  deleting an empty note stays silent). And `buildGrid()` repaints every tooth
  from state but creates the label cells bare, so after a re-init, an anatomy
  switch or a periodontal round trip a charted note kept its text and lost its
  badge; the label rows are now restored with it. Contributed by
  [@odontodev](https://github.com/odontodev).

  One consequence worth knowing: `onStateChange` now fires for settings changes
  too, so a subscriber that persists the export payload will be woken by a
  Settings-modal toggle even though the payload itself is unchanged (the
  autosave is debounced, so this costs one redundant write at most).

A full code review of this release found eighteen defects, across the new
interoperability work, the code splitting, and the periodontal round trip. All of
them are fixed here, each with a regression test.

One further finding was examined and deliberately left as it is: the three-step
visual severity ramp groups ICDAS 3 with 4, while the exported code follows ICDAS
itself and calls 3 "limited to enamel". These are two different scales, not one
scale used inconsistently, and both are now documented and pinned by a test.

- **The engine could not re-import its own refined ICD-10-CM codes.** The reverse
  code→diagnosis map was built from a pack's flat codes only, so the DX-8 subcodes
  the exporter itself emits (`K02.51`/`K02.52`/`K02.61`/`K02.62`, `K05.3xx`) came
  back unrecognised — and, with any other recognised Condition in the bundle, the
  tooth's real caries was turned into a false `suppress`. Every refined code now
  carries its reverse entry, kept beside the table it inverts.
- **One foreign Condition could wipe the whole chart's diagnoses.** The flag that
  engages the add/suppress diff was set for *any* recognised diagnosis key, so a
  single gingivitis or periodontitis Condition on one tooth (WHO `K05.1`, CM
  `K05.10`, SNOMED `66383009`/`699422003`, …) silently suppressed every
  rule-derived diagnosis on every *other* tooth. The diff now engages only for a
  catalog diagnosis, or for the engine's own `odontogram-dx-*` ids.
- **Milk-tooth diagnoses landed on a phantom tooth.** A tooth exported under its
  ISO 3950 deciduous code (`55`) was imported under that code instead of the
  permanent FDI storage key (`15`), creating a record that hydrate then dropped
  and leaving the real tooth with a false `suppress`. The Condition importer now
  maps deciduous codes the same way the registry and periodontal paths already
  did, and validates the tooth part of an id before it can become a record key.
- **Refuted, erroneous and resolved Conditions were imported as present
  findings.** `verificationStatus` `refuted`/`entered-in-error` and
  `clinicalStatus` `resolved` are now filtered out; absence of either element is
  still accepted, so the engine's own bundles are unaffected.
- **`parseFhirBundle()` could throw on a malformed bundle**, against its
  never-throws contract: a foreign resource whose `coding` was an object rather
  than an array reached an array method. All codings are now read defensively.
- **A cancelled or erroneous periodontal Observation was imported**; the
  importer now honours `Observation.status`.
- **HbA1c was read without its unit.** An IFCC `mmol/mol` result (a normal 42)
  was read as 42 %, clamped to the 20 % ceiling and turned a healthy patient into
  grade C. The unit is now honoured: `%` as-is, `mmol/mol` converted via the NGSP
  master equation, an unlabelled value accepted only where a percentage is
  plausible, and an uninterpretable unit ignored rather than guessed.
- **A periodontally healthy patient's risk factors reached the bundle at all.**
  Smoking status and HbA1c were emitted only as `evidence` of a periodontal
  Condition, so a healthy case exported neither and the case block came back
  empty on import. They are now exported as case data in their own right.
- **Diabetes status and cigarettes/day are exported and imported.** Neither was
  ever written to the bundle, and the 2017 grade only consults HbA1c when the
  diabetes status says `present` — so a FHIR round trip silently degraded the
  grade. Diabetes rides on its own evidence Observation, the daily count as a
  component of the smoking-status Observation. Four engine-local concepts were
  added to the published CodeSystem (218 → 222).
- **A recurrent lesion no longer exports a depth nobody assessed.** On a filled
  surface `cariesSeverity` holds a CARS score, which grades a recurrent lesion's
  extent rather than how deep it reaches, and hydrate INFERS a representative
  score for a legacy payload's unscored caried+filled surface. Both were read as
  an ICDAS depth, exporting "Caries limited to enamel" (`K02.0` / `K02.51` /
  `K02.61`) from a number that never said so. Depth on a recurrent lesion now
  comes from the radiographic depth alone; with none, the code stays the
  unrefined `K02`.
- **The plan chart no longer diverges from status by itself.** The lazy
  status→plan clone ran the hydrate with legacy inference ON, so the first
  switch to Plan mode invented a recurrent score on any caried+filled surface
  left unscored — different ICD codes per chart, with `getPlanChanges()`
  reporting nothing.
- **A SNOMED-only case-level Condition is recognised** on import, as the import
  contract already promised.
- **A foreign periodontal panel is read rather than discarded.** A half-
  millimetre probing depth was forwarded verbatim and then rejected by the
  integer clamp, which un-charted the site and took its margin and bleeding with
  it; it is now rounded to the engine's millimetre scale. Several panels for the
  same tooth (one per site, as some systems export) now merge instead of
  overwriting each other.
- **A gingival margin that was never recorded no longer comes back as 0.** CAL
  is exported for every charted site with the margin defaulting to zero, so the
  reconstruction turned "not recorded" into "measured 0 mm" on every round trip
  and filled the chart's blank inputs with zeros.
- **The periodontal chart follows a live anatomy switch.** It parses its own copy
  of the tooth templates, and that copy outlived the profile: switching profiles
  with the chart open kept drawing the previous profile's teeth.
- **Switching the tooth anatomy during the chunk download is no longer racy.**
  A selection issued while an earlier one was still loading could be undone by
  the in-flight request; the latest selection now always wins. A chunk that fails
  to load no longer poisons the profile for the rest of the session (the failed
  load was cached forever), `setToothAnatomy()` stays on the current profile and
  reports the failure on the console instead of rejecting, and the React layer no
  longer applies the measured layout to a grid still drawn on the classic
  profile — which collapsed the chart for the duration of the download.

Three further defects were found by comparing the engine with a downstream fork
by [@saegerdirk-star](https://github.com/saegerdirk-star), which had already
fixed them there. Each was confirmed in this codebase before the fix was taken
over, and each carries a regression test.

- **The PDF report no longer invents who the patient is.** With no name or date
  of birth on the case, the report printed "John Doe" and "1980-01-01" — plus an
  age computed from that date — exactly like real data. A report that looks
  complete while carrying a made-up date of birth is not an incomplete record
  but a wrong one: nobody holding it can tell. A missing field now prints "not
  specified" (the key already existed in all twelve languages and was never
  used), the row stays so it reads as "not recorded", and an age is only ever
  derived from a real date of birth. **The placeholder defaults are now empty**;
  a host that wants a placeholder can still set one with
  `setPdfSettings({ defaultName, defaultDob })` — it is printed, but never aged.
  The exam date still falls back to today, which invents nothing about the
  patient.
- **The periodontal chart drew every lower tooth the wrong way round.** It read
  only the template's `mirror` flag and ignored the 180° rotation every
  lower-arch tooth carries, so in both lower quadrants mesial pointed away from
  the midline — the opposite of the odontogram. Each tooth looked plausible on
  its own and only the pair read as swapped, which is why it went unnoticed; the
  upper arch has no rotation, so it was always right. Both anatomy profiles
  were affected.
- **A selection change is about six times faster.** Every click re-enables the
  whole control panel, and each control's label was looked up with its own
  document-wide query — through a tooth grid of some twenty thousand nodes —
  including for the controls that have no such label at all, which is every one
  of them in the current panel. The labels are now gathered in one pass.
  Measured under jsdom: about 380 ms per click before, about 65 ms after.

### CI

- **Browser-level tests (Playwright).** The 2,200-odd unit tests all run under
  jsdom, which has no layout engine and loads no chunks — so it could not see
  the two regressions a code review found in this release's measured-anatomy
  work. A small Playwright suite (`e2e/`, `npm run test:e2e`) now runs against
  the production demo build in a real Chromium: both arches of the classic and
  the measured chart laid out as one row each — including the moment while the
  measured artwork downloads, where the chart used to collapse into a single
  column; which language chunks are fetched, and when; that a language switch
  keeps the current language on screen until the new one arrives; the Arabic
  interface mirrored with the dental chart still left-to-right; and dark-mode
  text contrast. The assertions are geometric and structural, never pixel
  snapshots, so the suite gives the same answer on macOS and on the Linux CI
  runner. Each test was checked against the regression it guards: reintroducing
  it fails that test. It runs as a separate CI job, in parallel with the main one.

## [2.5.0] - 2026-09-10

### Added

- **Engine CodeSystem embedded in the FHIR export (issue #23 follow-up).** The
  Bundle now carries the engine's own `CodeSystem` resource (canonical
  `…/fhir/CodeSystem/odontogram`, placed right after the Patient) enumerating
  every code the export can emit under the local system — finding types taken
  straight from the clinical-axis registry, every enum value (repeated bare codes
  such as `none`/`mesial`/`temporary` are merged, their alternative displays kept
  as designations), the periodontal panel/index/qualifier codes, the 2017 stage/
  grade/extent summaries and case-condition laterality. Validators can therefore
  resolve the local codes from the Bundle itself instead of timing out on an
  unpublished system. Opt out with `includeCodeSystem: false` in the FHIR export
  options. The same resource is published as `fhir/CodeSystem-odontogram.json`
  (`npm run fhir:codesystem` regenerates it; a test keeps it in step with the
  generator, and a maximal-export test proves every emitted local code is
  covered). Plugin-defined `custom-state:<pluginId>` codes stay open-ended by
  design.
- **Guided tour: Diagnoses steps.** Two new tour steps introduce the per-tooth
  Diagnoses card and the Case / regional diagnoses pop-up button (18 steps in
  total), in all 12 UI languages.
- **README refresh in all 12 languages:** the project logo at the top, a pointer
  to the official Angular port (Angular Advanced Odontogram) under the API-docs
  link, the author linked to LinkedIn in the license section, and the 2.5.0
  features (Diagnoses card controls, the case-diagnoses pop-up, the official
  NEAK BNO-10 titles, the validator-clean FHIR export with the embedded
  CodeSystem).

- **Dental diagnosis coding (DX-0 foundation).** Charted findings now export as
  FHIR `Condition` resources with a WHO ICD-10 base coding, plus an optional
  pluggable national code pack (Settings → General → Diagnosis coding system;
  ships WHO-only + BNO-10). DX-0 covers caries (K02) and refactors the perio
  (K05) Condition to share the coding builder (default output unchanged). More
  findings, the diagnosis picker, and further packs (US ICD-10-CM, SNOMED) follow
  in later sub-projects.
- **Dental diagnosis coding: charted findings (DX-1).** Beyond caries, the FHIR
  export now derives WHO ICD-10 `Condition`s for pulp (K04.0/.1), apical
  (K04.4-.9, radicular cyst K04.8), root caries (K02.2/.3), tooth wear (K03.0-.2,
  .8), resorption (K03.3), calculus (K03.6), discoloration (K00.3/.8, K03.7),
  tooth loss (K08.1) and retained root (K08.3) — one Condition per finding per
  tooth, presence-gated. Fractures and peri-implant disease are not yet coded
  (no WHO ICD-10 code). The active national pack (e.g. BNO-10) still overlays.
- **Dental diagnosis coding: per-tooth picker + overrides (DX-2).** A new
  Diagnoses card lists a tooth's chart-derived ICD-10 diagnoses and lets the
  clinician suppress one or add a tooth-level diagnosis the chart does not
  represent; the effective coded set (derived − suppressed + added) drives the
  FHIR export and the coded-diagnoses summary/tooltip. Payload 2.21 (additive
  `dxOverrides`); the visual chart is unaffected.
- **Guided intro tour, reworked and extended.** The tour now steps with the left
  and right arrow keys (a teardown bug used to unbind the keyboard handler after
  the first step), targets the real restoration control instead of a control that
  no longer exists, points the numbering step at Settings (where numbering now
  lives) and the language step at the language menu, and grows from 12 to 16 steps
  with new steps for root canal treatment and the periodontal view (it switches
  into the periodontal view and back, and skips those steps when the periodontal
  chart is turned off). The Intro toolbar icon is now a play in a circle.
- **About and credits popup.** A new toolbar button after Import opens an About
  and credits dialog with a short program description, a contributor list that
  links each person to their GitHub profile, the external libraries the app is
  built with, an invitation to open a pull request, and a Star on GitHub badge. A
  GitHub link is also added to the toolbar. Translated into all 12 UI languages.
- **Community health files.** Added `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md` and
  `SECURITY.md`, and a Credits section to every language README in `lang/`.
- **Selectable tooth-anatomy profile (Settings → Odontogram → Tooth anatomy;
  #18/#22).** A new session-level setting chooses the tooth-anatomy profile:
  **classic** (the default, unchanged) or **measured**. The measured profile
  renders nine literature-measured tooth templates in a two-arch, per-tooth-width
  layout (from the cognovis "candidate anatomy" work), switchable at runtime via
  the shared session. The `tools/toothgen` Python generator (dev-only, out of the
  npm package) regenerates the measured drawings from their hand-authored source
  SVGs. No payload/render change for the classic profile; goldens byte-identical.
  **Known limitation:** the measured molar templates 17/46 omit ~16 milktooth /
  pulp-inflammation layers, so those specific findings do not draw on those
  positions in the measured profile.
- **Composable UI: declarative control cards (issue #20, Tier 3).** The control
  cards are being converted from imperative id-bound wiring to self-contained
  declarative React components (following `PerioSidebar`), one per release step,
  each reading engine state via a new `useEngineState()` hook and writing through
  new getters/selection-setters. Converted so far: the **Orthodontics** card
  (`OrthodonticsCard`; `getActiveOrtho()`, `setOrtho{Appliance,Drift,Vertical,Rotation}ForSelection`)
  the **Statuses** card body (`StatusesCard`; `getEdentulous()`, `resetMouth()`,
  reusing `setEdentulous`/`applyPrimaryDentition`/`applyMixedDentition`/`getStatusExtras`/`applyStatusExtra`)
  — also fully declarativizing the Edentulous toggle (its `aria-pressed` now derives
  from state, replacing the delegated handler + imperative syncs) — and the
  **Caries** card body (`CariesCard` + a reusable `SurfaceCross` per-surface grid
  component; `getActiveCaries()` + its selection setters), and the **Fillings** card
  body (`FillingsCard`, reusing `SurfaceCross` with the recurrent-caries + defect
  indicators and the simple/complex mode swap; `getActiveFillings()` + its setters),
  and the **Root / periodontium** card body (`RootPeriodontiumCard`;
  `getActiveRootPerio()` + its setters — pulp/endo optgroups with the endo↔pulpDx
  exclusion, apical/resorption/mobility/peri-implant/calculus/mods; the 6-site
  probing grid stays imperative for now), and the **Tooth details** card body
  (`ToothDetailsCard`; `getActiveToothDetails()` + its setters + `resetTooth()` —
  base/substrate/restoration with per-tooth option lists and `${type}|${material}`
  encode/decode, wear/discoloration, and the full row-visibility sweep incl. the
  `#extractionPlanRow` reparenting). With this, **all six control cards are
  declarative**: `wireControls()`/`syncControlsFromState()` no longer build or sync
  any control card, and the imperative `buildSelect` machinery is removed (only the
  carved-out 6-site perio probing grid remains imperative). Behavior and rendered
  DOM are unchanged. No payload/FHIR/render change; all goldens byte-identical;
  payload version unchanged.
- **Composable UI: on-demand surfaces (issue #20, Tier 2).** Control wiring is now
  re-runnable / idempotent, so a surface can **unmount and remount** (e.g. mount on
  demand in a drawer or tab) — the Tier 1 "mount every surface before init / hide
  with CSS rather than unmount" constraint is lifted. New exported `rewireControls()`
  and `rebuildGrid()` let a remounting surface rebind its fresh DOM (surfaces do this
  automatically on mount). Internally, per-element binding is deduplicated via a
  `WeakMap` marker (replacing the one-shot `controlsWired` guard), and the three
  former hide-instead-of-unmount workarounds (the control panel across the perio
  view, the chart column in the Dental Chart segment, and the Status|Plan toggle) are
  now real conditional mounts. `OdontogramShell`'s default composition is unchanged
  and still renders byte-identical DOM. No payload/FHIR/render change; all goldens
  byte-identical; payload version unchanged.
- **Composable UI surfaces (issue #20, Tier 1).** The shell's four UI regions are
  now exported as standalone components — `OdontogramTopbar`,
  `OdontogramChartSurface`, `ToothInfoSurface`, `ToothControlsSurface` — that a
  host can place in its own layout regions, together with a new
  `OdontogramProvider` and a `useOdontogramUi()` hook (plus the
  `OdontogramUiContextValue` type) for building custom surfaces. All surfaces
  share one package-owned session through the provider. `OdontogramShell` is
  unchanged and remains the supported all-in-one component — it is now a thin
  composition of these surfaces under the provider, and its rendered DOM is
  byte-identical to before (frozen by a new shell DOM-parity test). Tier 1
  keeps two documented constraints (one provider per document; surfaces mounted
  before `initOdontogram()` and hidden with CSS rather than unmounted); later
  tiers lift them. Session/composition only — no payload/FHIR/render change;
  SVG-fingerprint, FHIR-golden, and roundtrip fixtures byte-identical; payload
  version unchanged.
- **Fillings settings as controlled props (issue #17).** `<OdontogramShell>`
  now accepts the four fillings-tab settings as optional props —
  `fillingComplexity?: "complex" | "simple"`,
  `fillingDefectEnabled?: boolean`,
  `fillingMaterialAvailability?: Record<string, boolean>` (over
  `"amalgam" | "composite" | "gic" | "temporary"`, unknown keys ignored), and
  `fissureSealingEnabled?: boolean` — plus their write-back callbacks
  `onFillingComplexityChange(v)`, `onFillingDefectEnabledChange(v)`,
  `onFillingMaterialAvailabilityChange(material, enabled)` (per-material,
  mirroring the engine setter) and `onFissureSealingEnabledChange(v)`, fired
  from the Settings → Fillings tab. Unlike the `pulpDetailLevel`-style props,
  the sync is **defined-gated**: an omitted prop never writes the engine, so
  an imperative `setFillingComplexity()` call before mount is preserved and
  standalone mode is unchanged; a provided prop writes the engine and the
  React state together, so the Settings modal never shows a stale value. The
  `fillingMaterialAvailability` prop is dependency-keyed on a canonical
  serialized form (sorted keys) with a diff against the last applied record —
  an inline literal with identical content does not re-fire the engine writes.
  `FillingComplexity` is re-exported from the shell. Session-only state: no
  payload/FHIR/render change (SVG-fingerprint, FHIR-golden, and roundtrip
  fixtures byte-identical; payload version unchanged).
- **Fillings session-flag setters notify + are idempotent.** The four
  fillings setters (`setFillingDefectEnabled`, `setFillingComplexity`,
  `setFissureSealingEnabled`, `setFillingMaterialAvailability`) now follow the
  same convention as `setPulpDetailLevel`/`setSurfaceNotation`: an early
  return when the value is unchanged (no redundant
  `notifyStateChange()`/re-render), and a `notifyStateChange()` on every real
  change so `onStateChange` subscribers (e.g. hosts persisting preferences)
  observe fillings-setting changes. `setFillingMaterialAvailability` also
  ignores unknown materials without notifying.
- **Dental diagnosis coding: tooth fracture + peri-implant (DX-3a).** A broken
  tooth now codes to WHO ICD-10 **S02.5** (Fracture of tooth). Peri-implant
  mucositis and peri-implantitis are recognized as diagnoses but have no WHO
  ICD-10 code, so they are surfaced as "no WHO code" in the tooltip and summary
  and emit no FHIR Condition — a coding follows when SNOMED CT is activated.
  Payload unchanged (2.21); the visual chart is unaffected.
- **Dental diagnosis coding: case/regional conditions (DX-3b).** A new
  "Case / regional diagnoses" picker in the perio case panel authors whole-mouth /
  regional conditions (malocclusion & TMJ K07, oral cysts K09, salivary disease K11,
  stomatitis & oral mucosa K12/K13, arch-level developmental K00 — ~28 conditions),
  each optionally lateralized (left/right/bilateral). They export as patient-level
  FHIR Conditions and appear in the whole-mouth summary. Payload 2.22 (additive
  `caseConditions`); the visual chart and per-tooth data are unaffected.
- **Dental diagnosis coding: complete BNO-10 (Hungarian) pack (DX-4).** The BNO-10
  coding pack now carries Hungarian displays for every coded tooth-level and
  case-level diagnosis (selectable in Settings → diagnosis coding); case Conditions
  localize under the BNO system too. A new `CODING_PACKS.md` guide documents how to
  add another country's pack. No payload change (2.22).
- **Dental diagnosis coding: US ICD-10-CM pack (DX-5).** A selectable ICD-10-CM
  (Clinical Modification) coding pack — the first `modification`-class pack — that
  remaps the diagnosis code (not just the display) on tooth AND case Conditions
  (e.g. caries → K02.9, the K07 dentofacial anomalies → the M26 range), on top of the
  always-on WHO ICD-10 base. Reference/best-effort — verify against the official
  ICD-10-CM tabular list before US clinical use. No payload change (2.22).
- **Dental diagnosis coding: SNOMED CT overlay (DX-6).** An opt-in Settings toggle
  (SNOMED CT, default off) adds a SNOMED CT coding to each FHIR Condition alongside
  the WHO ICD-10 (and any national pack) coding. It codes the peri-implant findings
  (which have no WHO ICD-10 code) as SNOMED-only Conditions and adds a SNOMED
  laterality qualifier to case-condition bodySites. The seeded concept IDs are
  provisional — verify against the official SNOMED CT browser before clinical use.
  No payload change (2.22).
- **Dental diagnosis coding: FHIR import round-trip (DX-7).** `parseFhirBundle` now
  reconstructs the diagnosis layer from Condition resources — case/regional conditions
  (with laterality) and per-tooth diagnosis overrides (add/suppress, diffed against the
  re-derived chart) — completing the FHIR round-trip for our own exports. Chart-only
  bundles are unaffected. No payload change (2.22).

### Fixed

- **FHIR export now passes the HL7 validator's Bundle identity rules (issue
  #23).** validator.fhir.org flagged the `collection` Bundle on two counts: 32 of
  33 entries had no `Bundle.entry.fullUrl` (constraint bdl-15 requires one on
  every entry of a non-transaction Bundle), and the placeholder subject used
  `urn:uuid:odontogram-subject`, which is not a valid RFC 4122 UUID (the
  `urn:uuid:` scheme may only wrap a real UUID — the same latent fault sat on the
  Condition and evidence-Observation fullUrls). Every entry now carries a
  deterministic `id` plus an absolute, readable `fullUrl` under the engine's own
  FHIR base (`https://github.com/ZoliQua/React-Odontogram-Modul/fhir/<Type>/<id>`,
  a sibling of the local CodeSystem URL); per-tooth Observations derive their id
  from content (type + FDI tooth + finding code, ordinal-suffixed for per-surface
  repeats), and every `subject`/evidence reference points at those fullUrls. No
  random UUIDs, so the export stays golden-testable. The FHIR **import** is
  unaffected (it reads `resource.id`, never `fullUrl`); the JSON round-trip golden
  is byte-identical. The remaining validator messages are terminology-server
  `validate-code` timeouts on the engine's own (unpublished) CodeSystem — expected
  for a local code system, not a defect. Reported by @BabuBahir.
- **Dental diagnosis coding: verified the ICD-10-CM + SNOMED codes.** Corrected two
  provisional SNOMED concept IDs (pulpitis → 32620007, peri-implantitis →
  699422003) and added a SNOMED concept for peri-implant mucositis (699684005),
  and fixed the ICD-10-CM tooth-fracture display title; all ICD-10-CM codes were
  confirmed against ICD-10-CM 2026 and the SNOMED concepts against SNOMED CT
  International (CSIRO Ontoserver).
- **FHIR Condition ICD-10 code for the molar-incisor pattern.** A molar-incisor
  periodontitis emitted `K05.2` with a "Acute periodontitis" display, which is
  the WHO ICD-10 meaning of K05.2 (an unrelated diagnosis; the ICD-10-CM
  "aggressive periodontitis" meaning does not belong on an R4/WHO bundle). It now
  emits `K05.3` (Chronic periodontitis) like every other periodontitis; the
  molar-incisor pattern is still carried by the periodontal-extent stage entry.
- **Plugin `customStates` isolation between the status and plan charts.** An
  object-valued plugin state was shared by reference across the two charts (they
  are cloned via `serializeState` -> `hydrateState`, which passed `customStates`
  by reference), so mutating it in one leaked into the other. Object values are
  now deep-copied on hydrate.

### Changed

- **Case/regional diagnoses moved into a pop-up.** The "Case / regional
  diagnoses" list left the Periodontal-status sidebar and now lives in its own
  focus-trapped dialog (`CaseDiagnosesModal`), opened from a new **Diagnoses**
  button beside the Odontogram / Periodontal-status view toggle. The add-picker
  in the pop-up is code-first (`K07.6 …`) and code-sorted, matching the rows.
  (Shell-DOM parity fixture re-frozen for the one new button; the SVG/FHIR/
  round-trip goldens are byte-identical.)
- **Diagnoses row controls: exclude toggle + delete, and a full-delete that
  clears the chart.** Each diagnosis row is now three explicit parts — the
  code-first text, an **exclude** toggle (eye/eye-off icon with a hover tooltip;
  drops the finding from the FHIR export but keeps it on the chart), and a
  **delete** (×) button. Delete now calls a new `removeDiagnosisFromSelection`,
  which clears the underlying chart axis so the diagnosis **and** its glyph are
  removed (it also covers `caries`, clearing the surfaces). This replaces the old
  CSS-hidden suppress checkbox, whose "Exclude" label rendered as unclickable
  text. The periodontal Case/regional diagnoses list adopts the same code-first
  layout and an × delete icon, is sorted by ICD-10 code (`getCaseConditions` now
  code-sorts, so the list and its summary enumeration match the Diagnoses card),
  and its rows stay on one line (the × no longer wraps under a long label).
- **BNO-10 pack aligned to the official NEAK titles.** The Hungarian (BNO-10)
  diagnosis-coding pack now carries the official NEAK BNO-10 display strings
  (verified against the NEAK "3- és 4-jegyű BNO kódok" törzs) instead of the
  earlier clinician-friendly paraphrases, and uses the standard ICD-10 system URI
  (`http://hl7.org/fhir/sid/icd-10`) rather than the previous stand-in — the
  Hungarian codes are identical to WHO ICD-10, so a consumer sees one ICD-10 code
  with both English and Hungarian displays. All 53 codes were confirmed present in
  the official törzs, with one documented exception: oral mucositis (K12.3) is a
  valid WHO code but absent from the Hungarian BNO-10, so it keeps the WHO code
  with our own Hungarian display. Default (WHO-only) FHIR export is unchanged.
- **Diagnoses card: code-first, sorted, and add-writes-the-chart.** The per-tooth
  Diagnoses card now shows the ICD-10 code first (e.g. "K04.0 Pulpitis"), sorts the
  diagnoses by code, and — when you add a diagnosis from the picker — writes the
  underlying chart finding (so the glyph appears on the tooth and it derives/exports
  normally) instead of only tagging the coded layer. Plain caries stays authored per
  surface in the Caries UI. Suppressing a derived diagnosis remains coded-layer only.

### Security

- **Prototype pollution on FHIR import.** A crafted bundle whose `bodySite`
  carried a non-numeric tooth code (e.g. `"__proto__"`) reached `ensureTooth`,
  where the naive `if (!teeth[id])` guard returned `Object.prototype` and later
  writes leaked onto it. The importer now accepts only two-digit numeric tooth
  codes (rejecting `__proto__`/`constructor`/`prototype`) and `ensureTooth` uses
  an own-property check. Regression-tested.

### CI

- Run ESLint as a required CI step alongside type-check, test and build.

## [2.4.0] - 2026-08-11

### Added

- **Opt-in localStorage persistence.** `enablePersistence(options?)` /
  `disablePersistence()` / `clearPersistedState()` / `isPersistenceEnabled()`
  (new `src/persistence.ts`, re-exported from `src/App.tsx`) auto-save the
  status chart (and, optionally, the plan chart via `includePlan`) to
  `localStorage` on every state change and restore it on the next mount.
  Disabled by default — nothing is read from or written to storage unless a
  host app calls `enablePersistence()`, and it must be called **after** the
  odontogram has mounted (restore repaints the live DOM via `importStatus()`).
  A 4 MB size guard skips an oversized save instead of throwing; every
  storage/JSON failure is caught and routed to an optional `onError` callback
  (or `console.warn`) — this module never throws.
- **FHIR: deciduous ISO 3950 tooth codes.** Milk teeth now export the correct
  ISO 3950 deciduous bodySite codes (51-55/61-65/71-75/81-85 for FDI
  11-15/21-25/31-35/41-45) instead of the permanent-tooth code; import maps
  them back losslessly. A permanent-molar position incorrectly flagged
  `milktooth` (no deciduous equivalent) still exports its permanent code, with
  a console warning.
- **FHIR: ICDAS/CARS scoring coding on caries components.** A caries component
  with a charted severity now also carries a scoring-system coding alongside
  the surface coding — ICDAS (`https://www.icdas.org`, code `ICDAS-<n>`) on a
  primary (unfilled) surface, CARS (local code system, code `cars-<n>`) on a
  recurrent (filled) one. `valueInteger` is unchanged; round-trip import is
  unaffected.
- **CSP for the demo production build.** The Vite build now injects a
  `Content-Security-Policy` meta tag (`default-src 'self'; script-src 'self';
  style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src
  'self'; connect-src 'self'; object-src 'none'; base-uri 'self'`) into the
  built `index.html`; the dev server is unaffected. Host apps embedding the
  component should set their own CSP.

- **Settings panel reorganization.** The Settings dialog was restructured into
  General / Odontogram / Periodontal Chart / Tooth details / Caries / Fillings /
  Export Settings tabs (Panels→Odontogram, Periodontal→Periodontal Chart moved
  up, PDF Settings→Export Settings; the Pulp and Notes tabs were folded into
  Tooth details; a new Fillings tab was added). All additions are app-level
  session config with no payload/FHIR impact.
- **Export/import availability controls (General tab).** Per-format export
  (PNG/JPG/SVG/PDF) and per-source import (Status JSON / FHIR JSON) toggles — a
  disabled format/source is hidden from the export/import menu, and turning PDF
  off also disables the Export Settings tab.
- **On-screen odontogram controls (Odontogram tab).** A Plan-mode availability
  toggle (hides the Status|Plan switch), plus on-screen tooth spacing and
  tooth-number size (distinct from the export/PDF equivalents).
- **Periodontal Chart availability toggle** — hides the perio entry point and
  disables the rest of the tab when off.
- **Adjustable tooth-selection colour + border style** (Tooth details tab).
- **Fillings tab (new).** Filling-defect availability, filling complexity
  (complex per-surface / simple whole-tooth toggle with an all-surfaces defect
  select), per-material availability (amalgam/composite/glass-ionomer/temporary),
  and fissure-sealing availability.
- **Collapsible panel state + API.** The five side-panel cards (Controls,
  Statuses, Caries, Fillings, Root/Periodontium) track their collapsed/expanded
  state, exposed via `getCollapsedCards()` / `isCardCollapsed(id)` /
  `setCollapsedCard(id, collapsed)` / `toggleCollapsedCard(id)`. This is
  session-only UI-layout state — **not** serialized to the export payload (the
  payload version is unchanged), the same convention as `perioViewMode`.

### Changed

- **Idempotent session-flag setters.** `setPulpDetailLevel`, `setSurfaceNotation`,
  `setPerioViewMode`, `setPerioRowVisibility`, `setPerioIndexNameMode`, and
  `setPerioOverlayLayer` now return early when the new value equals the current
  one, avoiding a redundant `notifyStateChange()` and re-render.
- **Debounced persistence.** localStorage saves are debounced so a burst of
  edits coalesces into a single write; `disablePersistence()` flushes any pending
  save so the last edit is never lost.

- **Export Settings apply to the image exports too.** Show bone / show healthy
  pulp / tooth spacing / tooth-number size / chart border (+ the perio settings)
  now affect the PNG/JPG/SVG exports, not only the PDF report — via shared
  `buildOdontogramSvgForExport` / `buildPerioSvgForExport` helpers.
- **Fissure sealing** is now offered on premolars as well as first/second molars
  (previously molars only). The parity goldens were regenerated accordingly.

### Fixed

- The grouped dentition-summary table is now theme-aware (legible in dark mode).

### Security

- **Plugin SVG sanitization.** A plugin's `renderSvg()` return value is now
  passed through [DOMPurify](https://github.com/cure53/DOMPurify) (SVG
  profile + `svgFilters`, with `script`/`iframe`/`object`/`embed`/
  `foreignObject` forbidden outright) before it is inserted into the live
  chart via `innerHTML`; wholly-malicious output is dropped rather than
  partially rendered. Unwrapping the sanitized fragment is done structurally
  (DOM tree walk + `XMLSerializer`), not via regex, closing a theoretical
  `</svg>`-breakout gap. `dompurify` is a new bundled runtime dependency.
  Plugins still run as trusted code — only load plugins from sources you
  trust.
- **SNOMED dev server hardened** (loopback-only bind, input validation, 1 MB
  request body cap, rate limiting). This is an untracked local dev tool, not
  part of the published npm package.
- **npm audit:** fixed 16 vulnerabilities in dev dependencies (1 low, 3
  moderate, 11 high, 1 critical) → 0 remaining; lockfile-only change, no
  runtime dependency affected.

### Note

- The FHIR golden fixture (`src/__tests__/parity/fhir-golden.json`) was
  regenerated to reflect the two intentional export changes above (deciduous
  tooth codes, ICDAS/CARS coding). The SVG parity goldens
  (`src/__tests__/parity/svg-fingerprints.json`) were regenerated only for the
  fissure-sealant-on-premolars addition; all other tooth renders are unchanged.

### Docs

- **Codebase-wide comment cleanup.** Removed phase/task bookkeeping tags and
  removed-feature archaeology across all source files and rewrote the lasting
  comments into plain present-tense English (comment-only — no code changed).
- **README re-translations.** The Brazilian Portuguese and French READMEs were
  fully re-translated from the current English source; citation version, badges,
  and the UI-language list were corrected across every language README.

### Chore

- Added test coverage: `importStatus` fully-replaces-state isolation tests,
  no-op guard tests for the idempotent setters, and a recurrent-caries parity
  case (appended after the per-template loop to keep fixture indices stable).

## [2.3.0] - 2026-08-09

### Added

- **Multilingual PDF fonts.** The PDF report now embeds a bundled Unicode font
  so text renders correctly in every UI language instead of the built-in
  WinAnsi Helvetica (which garbled Hungarian `ő`/`ű` and could not draw
  Cyrillic/Arabic/CJK). A Roboto subset (Latin + Latin Extended-A + Cyrillic)
  covers `hu, en, de, es, it, sk, pl, ru, pt-br, fr`; Arabic (`ar`, Noto Naskh
  Arabic + a contextual-joining/bidi shaper, since jsPDF applies no OpenType
  shaping) and Simplified Chinese (`zh`, Noto Sans SC subset) are each
  lazy-loaded on demand. All fonts are bundled (offline, never fetched) and
  code-split so they stay out of the main bundle and load only for the language
  actually exported.
- **Grouped dentition summary table.** The whole-mouth Tooth-information panel
  and the PDF report replace the flat "permanent/missing teeth" lists with a
  table: one column per category (primary / permanent / implants / missing,
  non-empty only), one row per anatomical group, tooth numbers coloured by
  status — bold blue = has content, bold-italic red = has a problem — with an
  explanatory legend. A new PDF setting controls the grouping (whole mouth /
  jaw / quadrant / sextant).
- **PDF Settings tab** (General / Odontogram / Periodontal / Footer): colour
  theme, tooth spacing, chart border + thickness, tooth-number and perio font
  sizes, empty-row toggle, dentition-summary grouping, medical disclaimer and
  generator/attribution stamp.
- **PDF report polish.** Document title, medical/tabular section styling
  (Patient data, Dental chart, Diagnostics and findings, Periodontal
  description), computed patient age, and an end-of-document footer with
  disclaimer, generation/version stamp, and GitHub/DOI links.
- **Dynamic perio abbreviation glossary** in the PDF: only the codes/indices
  actually charted in the case are listed (PI, GI, mPI, mBI, KG, GT, CEJ, root
  concavity, furcation, Miller, mobility), in addition to the base PD/GM/CAL/BOP.
- **Odontogram-markable periodontal findings always summarised.** Inflammation
  and mobility now always appear in the odontogram summary/description (and the
  PDF) even when no periodontal module is charted.
- **Brand logo** in the component header.

### Changed

- **PDF tooth spacing.** Odontogram spacing options were re-scaled (the old
  "wide" was dropped; the default is now the tighter "medium", with a new,
  closer "close"). The periodontal chart's tooth spacing now packs the arch
  artwork with the same geometry as the number rows.
- **Chart border colour** is now theme-driven (the colour picker was removed);
  border thickness is disabled when the border toggle is off.
- **Findings layout.** Per-axis findings (caries, endo, diagnoses, wear, …) get
  their own titled "Diagnostics and findings" section; implants are shown only
  in the dentition table (no longer duplicated as a findings row); the flat
  permanent/missing prose lists were removed in favour of the table.
- **"Show empty rows"** (perio PDF) now defaults to off.

### Fixed

- **Periodontal chart now stays in sync with the odontogram.** A tooth marked
  missing (or an extraction socket) draws no crown in the perio chart (its
  column is kept so the number rows stay aligned), and a primary tooth renders
  the deciduous artwork — on screen and in the PDF export.
- **Periodontal "tooth spacing" no longer distorts the chart.** The arch
  artwork previously ignored the spacing setting while the number rows re-spaced,
  drifting teeth, curves and labels out of alignment; both now share one geometry.
- **First-column overflow** in the dentition summary table (long group labels no
  longer overlap the first data column — the label column is wider and wraps).
- **Classification no longer duplicated** in the perio chart image (it lives only
  in the "Periodontal description" table).

### Chore

- **ESLint is usable again.** The flat config now ignores `dist/`, `docs/`,
  `coverage/` and build metadata (previously it linted the build output,
  producing thousands of spurious errors). Dead code and unused imports were
  removed, intentional `_`-prefixed args are allowed, and `no-explicit-any` is a
  warning (the engine deliberately uses `any` at DOM/SVG boundaries).

## [2.2.1] - 2026-08-06

### Added

- **Per-tooth notes surfaced in the Tooth-information panel and the PDF report.**
  A new "Individual notes" row (above Caries, one line per tooth that carries a
  note) appears in the whole-mouth summary and, as its own section, in the PDF
  export — both gated on the notes-enabled setting and hidden when no tooth has
  a note. `getOdontogramSummary()` gains an `individualNotes` field;
  `hasAnyToothNote()` is exported.
- **PDF export dialog: patient date of birth.** New `patientDob` case-identity
  field (`setPatientDob`, ISO `YYYY-MM-DD`), shown 2nd in the header (after
  name, before exam date). Payload version **2.19 → 2.20** (additive,
  omit-when-empty).

### Changed

- **PDF export options split.** The former combined "Odontogram + description"
  checkbox is now two independently-selectable options (chart image /
  description), plus a third for the individual-notes section (disabled when no
  tooth has a note). The exam date now defaults to today (still editable), and
  the report renders with placeholder identity ("John Doe" / "1980-01-01") when
  fields are left empty, so export always succeeds.
- **Plan mode shows only plannable treatment.** Clinically status-only findings
  are hidden while the Plan chart is active: the base picker offers only
  Missing / Permanent / Implant; the Caries section, tooth wear, discoloration,
  and the whole periodontal block (mobility, 6-site probing grid,
  inflammation/parodontal mods, calculus, peri-implant status) are hidden; the
  pulp/endo picker keeps endodontic TREATMENT (root canal / post / apicoectomy /
  parapulpal pin) but hides pulp-diagnosis, apical-diagnosis, periapical-lesion,
  and root-resorption. Restoration, prosthesis, orthodontics, crown-need/replace
  and extraction-plan remain plannable.
- **Lower-arch bridge saddle geometry** re-anchored to the true geometric mirror
  of the (well-fitting) upper value (`1 - SADDLE_Y_FRACTION`) so both arches are
  consistent by construction.
- Module brand name is now **React Advanced Odontogram** (npm package name and
  GitHub repository unchanged).

### Fixed

- **Periodontal Status → Odontogram view no longer becomes unresponsive.** The
  odontogram control panel is kept mounted (CSS-hidden) while the Periodontal
  Status view is active, instead of being unmounted and re-mounted, so its
  one-shot event wiring survives the round-trip.
- **PDF export patient-name field now accepts spaces** (the input is buffered
  locally and committed on blur/export instead of being trimmed per keystroke).
- **Periodontal Status band labels** are centered — "▲ Buccal ▲" above the
  central index band and a new "▼ Lingual / Palatal ▼" below it, on both arches.

## [2.2.0] - 2026-08-06

### Added

- **French (`fr`) UI language** — 12 UI languages total (machine-translated,
  native-speaker review pending). Contributed via PR #13.
- Export `initOdontogram` and `destroyOdontogram` from public API
- Export `getStatusChart`, `getPlanChart`, and `setPlanChart` for programmatic state
  hydration
- Export `getChartMode` and `setChartMode` for chart-mode lifecycle control
- Export `setNumberingSystem` from public API
- Export `getPlanChanges` for status-vs-plan diff
- Export `openPerioOverlay`, `closePerioOverlay`, `isPerioOverlayOpen` for
  programmatic perio-chart control
- Export `hasAnyPerioData` for perio data presence check
- Export `exportStatus` and `importStatus` for JSON export/import
- Export `exportPdf`, `exportPerioImage`, `exportPerioSvg` for periodontal export
  formats

### Fixed

- `exportStatus` and `importStatus` were module-private despite being fully
  implemented — added missing `export` keyword

### Security

- Upgraded `jspdf` 4.1.0 → 4.2.1, resolving 3 high-severity advisories
  (SNYK-JS-JSPDF-15322679 / -15322681 / -15322684). Based on Snyk PR #11.

### Changed

- README restructured for npm: the per-language documentation links moved to the
  top of the root README; fixed the demo URL (`react-odontogram-modul.vercel.app`);
  French added across every language switcher and enumeration.

## [2.1.0] - 2026-08-04
### Changed
- **Slimmer install (dependency diet).** Removed three unused runtime
  dependencies (`react-router-dom`, `react-hook-form`, `nanoid`) — they were
  never imported by the library (verified against the built bundle). The only
  remaining runtime dependency is `jspdf`.
- **`jspdf` is now lazy-loaded.** `exportPdf()` loads jspdf via a dynamic
  `import("jspdf")` on the PDF-export path instead of a static top-level import,
  so consumers who never export a PDF no longer pull jspdf (and its
  html2canvas/dompurify deps) into their main bundle.
- **Single bundled type declaration.** The build now emits one
  `dist/index.d.ts` (via `vite-plugin-dts` + `@microsoft/api-extractor`)
  instead of a tree of per-file `.d.ts` — hides internal `__*ForTest`
  declarations and resolves cleanly under `node16`/`nodenext` module
  resolution (no more extensionless-relative-import warnings from
  are-the-types-wrong).
- **README restructured for npm.** The root `README.md` is now a concise,
  npm-friendly landing page with **absolute image URLs** (so screenshots and
  the DOI badge render on npmjs.com, which does not ship the repo's relative
  image paths). The full English and Spanish documentation moved to
  `lang/README-en.md` / `lang/README-es.md`; every language switcher was
  updated accordingly.
### Notes
- No runtime behavior, API, or payload change — full test suite green, SVG
  parity byte-identical. `jspdf` remains a regular dependency (still installed);
  only its loading is deferred.

## [2.0.2] - 2026-08-03
### Changed
- **npm package renamed** from `react-odontogram-modul` to
  **`react-advanced-odontogram`** — the previous name was too close to the
  unrelated `react-odontogram` package. Same version (2.0.2), same code; only
  the published package name changes. The old `react-odontogram-modul` name is
  deprecated on npm and points here. The display name ("React Odontogram
  Modul/Module"), the GitHub repository, and the demo URL are unchanged.
- **Docs:** every language README now shows a language-specific Overview
  screenshot (`lang/screenshot_<lang>_odontogram.png`) in place of the shared
  preview image, and a periodontal-chart screenshot
  (`lang/screenshot_<lang>_perio.png`) above the periodontal-charting feature.
  Version aligned to 2.0.2 across package.json, CITATION, README badges and the
  regenerated TypeDoc docs. No code, API, behavior, or payload change.

## [2.0.1] - 2026-08-03
### Changed
- **Docs:** added a live npm version badge (shields.io, links to
  npmjs.com/package/react-odontogram-modul) to every language README, placed
  just before the MIT license badge. Regenerated the TypeDoc API docs. No code,
  API, behavior, or payload change.

## [2.0.0] - 2026-08-03

First release published to npm as a consumable React component library
(`react-odontogram-modul`). This is a **major** version bump because the
distribution model changes — React becomes a peer dependency and the package
ships ESM-only — even though the component's runtime behavior, data model and
FHIR output are unchanged.

### Added
- **Publishable npm package.** The module can now be built and published as a
  consumable library, not only run as a demo app:
  - `npm run build:lib` (new `vite.lib.config.ts` + `tsconfig.build.json`)
    emits `dist/odontogram.js` (ESM), a single `dist/style.css`, and `.d.ts`
    types. The existing `npm run build` (demo/GitHub-Pages site) is unchanged.
  - `package.json` gains `exports` (`.` → types + `import`; `./style.css`),
    `main`/`module`/`types`, `files`, `sideEffects`, `engines`, and package
    metadata; `private: true` was removed.
  - New public entry `src/index.ts` exports `OdontogramShell` (default **and**
    named) plus everything `App.tsx` already surfaced.
  - React/ReactDOM moved to `peerDependencies` (`^18 || ^19`) to avoid a
    duplicate React in consumer bundles.
  - CI (`.github/workflows/ci.yml`) and tag-triggered npm publish
    (`.github/workflows/publish.yml`) with provenance; `.nvmrc`.
### Changed (BREAKING)
- **React / ReactDOM are now `peerDependencies`** (`^18 || ^19`) instead of
  regular dependencies — a consuming app must install `react` and `react-dom`
  itself. This prevents a duplicate React copy / "Invalid hook call" errors.
- **The package is ESM-only** — there is no CommonJS build. Consume it from a
  bundler that supports the `exports` field (Vite, webpack 5, Next.js, Rollup,
  esbuild, Parcel).
- **The stylesheet must be imported separately** —
  `import "react-odontogram-modul/style.css"`. It is no longer implied by
  importing the component.
### Changed
- **Tooth-template and inline-icon SVGs are now inlined into the JS bundle**
  (`?raw` imports) and parsed directly instead of being fetched at runtime from
  emitted asset URLs. This makes the built library self-contained and portable
  to any consumer bundler (previously the fetched hashed asset URLs would 404
  in a downstream app). Rendering is byte-identical — SVG-fingerprint parity is
  green.
### Notes
- Consumers must import the stylesheet once:
  `import "react-odontogram-modul/style.css"`. The package is
  **ESM-only** and targets bundler module resolution (Vite/webpack/Next/esbuild).
- **Known limitation:** engine state is a module-level singleton, so only one
  `<OdontogramShell>` instance per page is supported in this release.
- Behavior/derivation/serialization/FHIR are unchanged; payload version stays
  **2.19**.

## [1.50.0] - 2026-08-03
### Added
- **Arabic (`ar`) and Simplified Chinese (`zh`) UI languages** — 11 UI languages total (HU/EN/DE/ES/IT/SK/PL/RU/PT-BR/AR/ZH). Both ship the full 749-key translation block (matching Hungarian's key set, enforced by `translations.test.ts`), a `language.*` self-label, and an entry in the language switcher and `Language` union (`src/i18n/translations.ts`).
- **RTL layout for Arabic.** The app root mirrors to right-to-left whenever `ar` is active (`dir` reactive to the language, `RTL_LANGUAGES`/`isRtl()` in `src/App.tsx`), while the dental chart (`#toothGrid`) and the periodontal charts (`.dental-chart-column`, `.perio-fullgrid-scroll`, `[data-perio-arch]`) stay pinned `dir="ltr"` — both via the JSX `dir="ltr"` attribute and a defensive CSS `direction: ltr` rule — so tooth geometry, numbering, and mesial/distal orientation never flip.
- **Per-language READMEs** — `lang/README-ar.md` and `lang/README-zh.md`, added to every README language switcher.
- Both new languages are **machine-translated**; native-speaker review is pending.
### Notes
- UI/i18n/CSS-only — no change to `odontogram.ts` derivation/serialization, any `fhir/*` builder, or the SVG render itself. SVG-fingerprint, FHIR-golden, and roundtrip-golden parity fixtures are byte-identical to 1.49.0. Payload version stays **2.19**.

## [1.49.0] - 2026-08-03
### Added
- **Standalone periodontal chart export (SVG/PNG/JPG).** `buildPerioSvg()` (`src/perioExport.ts`) renders the FULL perio chart — tooth graphics, numeric rows, and the 2017 classification block — as one standalone vector SVG, built headlessly from the active chart's state (not from the mounted `PerioChart` DOM). `exportPerioSvg()` / `exportPerioImage("png"|"jpg")` download it, wired to three new export-menu items ("Perio SVG/PNG/JPG"); all three are disabled whenever `hasAnyPerioData()` is false.
- **`hasAnyPerioData()`** — true iff any periodontal axis is charted anywhere in the mouth. Drives the perio export auto-skip and disables the perio export-menu items on a blank chart.
- **PDF report export.** `exportPdf(opts)` (`src/perioPdf.ts`) assembles a jsPDF-native report — vector text via `.text()`, raster odontogram/perio-chart images via `.addImage()` — with **no svg2pdf.js dependency** (jsPDF was already a dependency; this is its first use). Sections are individually optional (`{patientData, odontogram, perioStatus, perioDescription}`); the two perio sections auto-skip whenever `hasAnyPerioData()` is false regardless of the requested options. A shared `rasterizeSvgToPng`/`rasterizeSvgToCanvas` helper (extracted from `exportImage`) is reused by `exportPerioImage` and `exportPdf`.
- **`ExportOptionsModal`** — the "PDF report…" export-settings dialog (mirrors `DualStateConfirm`'s focus-trapped dialog contract). Four section checkboxes (patient data, odontogram, perio status, perio description — default all ON; the two perio checkboxes are disabled with a "no perio data" hint when `hasAnyPerioData()` is false), plus patient-name and exam-date inputs wired straight to the case metadata.
- **Case metadata: patient name + exam date.** `caseMeta` gains `patientName` (trimmed string or `null`) and `examDate` (`YYYY-MM-DD` or `null`) — identity-only fields feeding the PDF report header, via `setPatientName`/`setExamDate`. Payload version **2.18 → 2.19** (additive). **Not** part of the FHIR export.
- **mPI/mBI implant-gating.** The peri-implant Mombelli indices (mPI/mBI) now render as rows only in an arch that contains at least one implant tooth, on both the live perio chart and the new SVG/PDF exports — an arch with no implants no longer shows two empty index rows.
- Disabled export-menu items get a dedicated CSS style (greyed out, matching the new `hasAnyPerioData()`-gated menu entries).
### Notes
- SVG-fingerprint and FHIR-golden parity fixtures are byte-identical to 1.48.0 (the new exports are additive, non-rendering paths; `patientName`/`examDate` are not FHIR fields). The roundtrip-golden fixture changes only by its version string (`2.18` → `2.19`).

## [1.48.0] - 2026-08-01
### Changed
- **Perio chart layout: central index band, split buccal/palatal graphics (UI-3a).** Each arch's tooth graphic is now drawn as **two separate SVGs** — a buccal aspect above, a palatal/lingual aspect below — instead of one continuous occlusal-to-occlusal arch, both sharing a **uniform crowns-to-band orientation** so the crowns of both aspects face the new **central perio index band** between them and the roots face outward toward the tooth-number rows. That band carries the indices shared across the whole tooth rather than split by aspect: **Miller recession class** moved to the very top of the arch (near the buccal aspect, replacing its previous per-tooth-row placement), and **Plaque/PI/GI/mPI/mBI** now render as a single **anatomical diamond tile** per tooth (buccal tip up, lingual tip down, mesial/distal on the middle row — swapped per side of the arch so mesial always points toward the midline) instead of four separate cross-shaped buttons. A `▲ Buccal … Lingual/Palatal ▼` label orients the band. The legacy single-arch builder (`buildArchGraphic`/`archOrientTransform`/`isUpperArch`) is retired in favor of the new split builders (`buildBuccalArchSvg`/`buildPalatalArchSvg`).
- Purely presentational, client-generated chart geometry — no change to `odontogram.ts` derivation/serialization, `perioClassification.ts`, or any `fhir/*` builder; the perio chart is not part of the golden fixtures. SVG-fingerprint, FHIR-golden, and roundtrip-golden fixtures are byte-identical to 1.47.0; payload version stays **2.18**.

## [1.47.0] - 2026-08-01
### Added
- **Settings → "Periodontal" tab.** A new Settings tab with 16 per-index show/hide toggles for the perio-chart rows — grouped **Pocket** (PD/GM/CAL/BOP), **Hygiene** (Plaque/PI/GI), **Mucogingival** (CEJ visibility/Root concavity/KG/GT), **Support** (Furcation/Mobility/Miller class), and **Peri-implant** (mPI/mBI) — each row with its own description, defaulting all-visible; deselecting a row hides it from the perio-chart grid. A second option lets index row labels display **translated** (the existing localized text, default) or **canonical** — a fixed English/Latin standard scientific name (e.g. "Modified Sulcus Bleeding Index (mBI)") shown identically regardless of the active UI language; the "i" info-button tooltips always stay localized in either mode.
- Both `perioRowVisibility` and `perioIndexNameMode` are session-level app preferences, following the same pattern as the existing `perioViewMode` setting — a module-level flag with a getter/setter that calls `notifyStateChange()` on change, wired into `SettingsModal.tsx`'s declarative tab registry.
- App-preferences only — neither flag is part of a tooth's state or the case-level metadata, so neither is ever serialized. `collectExportPayload`/`getPlanChart`/hydrate are unchanged, no `svgLayer` axis is touched by the flags themselves (only which existing rows/labels render), and no FHIR builder is touched. SVG-fingerprint, FHIR-golden, and roundtrip-golden fixtures are byte-identical; payload version stays **2.18**.

## [1.46.0] - 2026-08-01
### Changed
- **Periodontal view redesign, renamed "Periodontal Status".** The `Odontogram | Dental Chart` view toggle and the chart header now both read **"Periodontal Status"**. While that view is active, the right panel is no longer the odontogram's Controls panel — it's repurposed into a dedicated **perio-context sidebar** (`PerioSidebar`) carrying Patient data, the 2017 classification panel, and the whole-mouth periodontal summary, extracted out of the chart body and view-gated so it only shows in the periodontal view. The perio index rows (PD/GM/CAL/BOP + mobility + furcation + plaque) now show their **full names** instead of abbreviations, in **larger, more touch-friendly cells**. The arch chart itself now **dynamically scales to fill the available width** (a `ResizeObserver`-driven fill-scale through the shared `archToothLayout` geometry) instead of a fixed size, so it's responsive at any window size.
- Purely presentational — no change to `odontogram.ts` derivation/serialization, `perioClassification.ts`, or any `fhir/*` builder. SVG-fingerprint, FHIR-golden, and roundtrip-golden fixtures are byte-identical to 1.45.0; payload version stays **2.18**.

## [1.45.0] - 2026-08-01
### Added
- **2017 World Workshop periodontal classification (diagnosis/stage/grade/extent), derived-with-override.** A pure derivation core (`src/perioClassification.ts`) computes `diagnosis` (health/gingivitis/periodontitis, from interdental CAL ≥1mm at ≥2 non-adjacent teeth or the buccal/oral fallback, else %BOP-gated gingivitis), `stage` (I-IV, from worst interdental CAL / max radiographic bone loss %, escalated by PD ≥6mm or furcation ≥II, overridden to IV by ≥5 teeth lost to periodontitis), `grade` (A-C, from the %RBL÷age ratio modified by smoking/HbA1c risk buckets), and `extent` (localized/generalized/molar-incisor pattern) from the charted per-tooth perio data and the P4a case metadata. Four per-axis clinician overrides — `setDiagnosisOverride`/`setStageOverride`/`setGradeOverride`/`setExtentOverride` (each a valid enum value or `null` to clear/revert to derived) — let a clinician correct any single axis without touching the others; `getPerioClassification()` returns the final (override ?? derived) value per axis alongside the untouched `derived` result and an `overridden` flag per axis. Surfaced as a classification panel on the Dental Chart and a compact fragment on the whole-mouth periodontal summary line.
- **The engine's first FHIR `Condition`** — the 2017 World Workshop periodontitis/gingivitis diagnosis, BNO/ICD-10 K05.3 (chronic periodontitis) / K05.2 (molar-incisor-pattern periodontitis) / K05.1 (chronic gingivitis), emitted only when the final diagnosis is gingivitis or periodontitis (a "health" diagnosis emits nothing). `Condition.stage[]` carries one type-differentiated entry per applicable axis — periodontal stage (periodontitis + a concrete stage only), grade (whenever not indeterminate), extent (whenever applicable) — each an engine-local `type`/`summary` CodeableConcept pair (SNOMED deferred). `Condition.evidence[]` references smoking-status and HbA1c Observations, emitted only when those case-metadata fields are actually charted. Deterministic (fixed ids, no Date/random) — the four parity fixtures all derive `health` (no perio/case data charted), so they emit no Condition and the FHIR golden stays byte-identical; a diseased case does emit one (covered by `p4b-condition-fhir.test.ts`).
- Neither the classification derivation nor its overrides have an `svgLayer` → the odontogram render is unchanged, SVG-fingerprint parity byte-identical. Payload version **2.18** (additive — four new omit-when-default `caseMeta` override fields).

## [1.44.0] - 2026-07-31
### Added
- **Case-level metadata object.** The engine's first case-level object — a single shared block (not per-tooth, not dual-state, mirrors the top-level `globals` payload key), carrying patient **age**, **smoking status** (never/former/current, + cigarettes/day), **diabetes status** (none/present, + HbA1c %), and two perio summary stats: **teeth lost to periodontitis** and **max radiographic bone loss %**. Surfaced as a collapsible panel on the Dental Chart (7 controls, live-updating, read-only-aware) and as a compact fragment appended to the whole-mouth periodontal summary line (e.g. "Age 54 · current smoker (12/day) · diabetic (HbA1c 7.8%) · max RBL 45% · 3 teeth lost to perio") — only the fields actually charted are shown. Public API: `getCaseMeta()`, `setCaseAge`/`setSmokingStatus`/`setCigarettesPerDay`/`setDiabetesStatus`/`setHba1c`/`setToothLossPerio`/`setMaxRblPercent`, `resetCaseMeta()`. Both charts (status + plan) carry the same shared case block; cleared on Reset All.
- No FHIR representation yet — this is pure case-context data feeding the periodontal staging/grading classification that follows in the next sub-project. SVG-fingerprint parity byte-identical (no `svgLayer`, nothing renders on the odontogram). Payload version **2.17** (additive).

## [1.43.0] - 2026-07-31
### Added
- **Mombelli modified Plaque Index (mPI)** and **Mombelli modified Sulcus Bleeding Index (mBI)** — implant-only, per-surface graded findings (0-3, mesial/distal/buccal/lingual), each surfaced as a Dental Chart row with an info popup, in the tooth tooltip, and in the whole-mouth summary. Both are gated to implant teeth end-to-end — the setter no-ops on a non-implant tooth, and the Dental Chart cell is active only on an implant. Exported to FHIR as additional per-surface graded components on the per-tooth periodontal Observation (engine-local codes; no dedicated LOINC yet).
- Consolidated the Dental Chart's overlay whole-mouth read-out (`#perioOverlayReadout`) to also cover `pi`/`gi`/`kg` (previously only `bop`/`plaque` had one), closing a gap left over from the earlier graded-indices release.
- Neither axis has an `svgLayer` → the odontogram render is unchanged, SVG-fingerprint parity byte-identical. Payload version **2.16** (additive).

## [1.42.0] - 2026-07-31
### Added
- **Silness-Löe Plaque Index (PI)** and **Löe-Silness Gingival Index (GI)** — per-surface graded findings (0-3, mesial/distal/buccal/lingual), each surfaced as a heat-bucketed Dental Chart row, in the tooth tooltip, and in the whole-mouth summary. Exported to FHIR as additional per-surface graded components.
- **Keratinized gingiva width (KG)** — a per-tooth buccal measurement in mm (0-15), charted like the other mm-based perio findings, shown as a Dental Chart row, in the tooltip, and in the summary. Exported to FHIR.
- **Gingival thickness phenotype (GT)** — a per-tooth categorical finding (unknown / thin / medium / thick) and **Miller recession class** — a per-tooth categorical finding (none / i / ii / iii / iv), each as a Dental Chart row with an info popup, surfaced in the tooltip/summary, and exported to FHIR.
- All five axes are pure per-tooth data (no `svgLayer` → the odontogram render is unchanged, SVG-fingerprint parity byte-identical). Payload version **2.15** (additive).

## [1.41.0] - 2026-07-11
### Added
- **Cairo recession type** (RT1–RT3) — computed from the attachment levels already recorded (interproximal vs buccal CAL on a tooth with buccal recession) and shown as a Dental Chart overlay layer + in the tooth tooltip / whole-mouth summary. Derived, no new data.
- Two per-tooth findings: **CEJ visibility** (none / detectable / not-detectable — affects CAL/recession accuracy) and **root concavity** (none / mild / deep), each as a Dental Chart row with an info popup, surfaced in the summary, and exported to FHIR. Payload 2.14 (additive).

## [1.40.0] - 2026-07-11
### Added
- **Index switcher on the Dental Chart.** A toggle row highlights the teeth by a chosen periodontal measure — probing depth, CAL, recession, plaque, bleeding, or ≥5 mm/≥6 mm deep-pocket heat — repainting the same tooth diagram (one canvas, swappable layer). All layers are computed from the data you already entered (no new measurements); API `getPerioOverlayLayer()` / `setPerioOverlayLayer()`.
- **Info popups on the perio rows.** A small "i" icon on each row label (PD, GM, CAL, BOP, plaque, furcation, mobility) opens a short explanation of that index. No payload/FHIR change.

## [1.39.0] - 2026-07-11
### Changed
- **Smarter Status ↔ Plan editing.** After a plan exists, editing a tooth's **status** now updates the **plan** too — *as long as you haven't planned anything on that tooth yet* — so correcting the current reality no longer shows up as a planned change in the "What changes" box. If you edit the status of a tooth that **does** have planned changes, a **confirmation** appears first; on confirm the status change applies (and the plan stays as planned, so the difference is shown). Whole-mouth actions (Statuses presets, Edentulous, dentition presets) follow the same rule atomically — one confirmation, applied all-or-nothing. No payload/FHIR change.

## [1.38.0] - 2026-07-11
### Changed
- **Graphical Dental Chart polish.** The tooth arches now face **occlusal-to-occlusal** (upper crowns down, lower crowns up, like the odontogram); a **numbered millimeter guide grid** is drawn behind the teeth (a pocket's depth reads directly against the mm lines); the diagram is **larger and scales with the window**, with tighter tooth spacing; and an **implant graphic** is shown for implant teeth (instead of the natural tooth shape). No payload/FHIR change (the graphic reads template artwork into its own DOM — SVG-fingerprint parity byte-identical).
### Added
- Furcation and plaque status→plan changes now surface in the **"What changes"** box.

## [1.37.0] - 2026-07-11
### Added
- **Furcation** charting (Glickman I–IV, per entrance) on the teeth that have furcations — maxillary molars (3 entrances), mandibular molars (2), maxillary first premolars (2) — and **plaque** charting (O'Leary, per-surface presence → whole-mouth **plaque index PI%**), both as rows in the periodontal grid and the graphical Dental Chart, with a summary showing max furcation + PI%. Furcation is exported to FHIR (LOINC `34015-8`, per entrance). Public API: `setFurcation`/`getToothFurcation`/`furcationEntrances`, `setPlaque`/`getToothPlaque`. Payload version **2.13** (additive).
### Fixed
- Probing depths **10–15 mm** are now enterable via the keyboard (type `1` then a second digit; single digits `2`–`9` still auto-advance), so deep pockets no longer require the spinner.
- Toggling **read-only** while the periodontal chart is open now locks it live (previously the lock only applied to the main panel).

## [1.36.0] - 2026-07-11
### Added
- **Graphical periodontal chart ("Dental Chart" view).** The periodontal chart is now drawn like a real perio chart — the teeth rendered in a continuous arch (reusing the existing tooth artwork), with a red **CEJ reference line** and a **gingival-margin / pocket-depth curve** (a filled band) plotted over the teeth from the per-site data, the number rows (probing depth, gingival margin, CAL, bleeding, mobility) aligned in columns above/below the teeth, and a summary (avg PD, avg CAL, %BOP). Deep pockets visibly dip toward the root; recession shows the margin below the CEJ.
- **Presentation is switchable:** an `Odontogram | Dental Chart` **view toggle** (default) swaps the main chart area, and a **Settings option (`perioViewMode`)** can switch it back to the previous **popup** overlay. New API `getPerioViewMode()` / `setPerioViewMode()`. The perio chart remains a separately-invocable component (`PerioChart` export + `openPerioOverlay`/…) for host integration. The base odontogram is never re-rendered (hidden but mounted) — SVG parity byte-identical; no payload/FHIR change.

## [1.35.0] - 2026-07-11
### Added
- **Periodontal charting grid** — a full-mouth clinician-style perio chart: all teeth × 6 sites, with probing depth, gingival margin, bleeding-on-probing, derived CAL, and mobility, plus a whole-mouth summary (charted sites, %BOP, worst CAL, max PD). **Keyboard auto-advance** entry (type a probing-depth digit → focus jumps to the next site in charting order; arrows navigate; space toggles BOP; a leading `-` primes a negative gingival margin; clearing a depth un-charts the site).
- The perio chart is a **separately-invocable overlay** so a host application can call up the periodontal chart independently of the base odontogram: `PerioChart` is a named export, and `openPerioOverlay()` / `closePerioOverlay()` / `isPerioOverlayOpen()` drive it programmatically. It shares the same loaded case as the base chart (one case, two surfaces) and is dual-state aware. Render of the base odontogram is byte-identical (the overlay layers over it; no payload/FHIR change). Second sub-project of the periodontal arc; furcation + plaque follow in P2b.

## [1.34.0] - 2026-07-11
### Added
- **Periodontal charting — data core (6 sites/tooth).** Each tooth now carries a `perio` record with per-site **probing depth (PD)**, **gingival-margin position** (signed vs the CEJ), **bleeding on probing (BOP)**, and suppuration, over the six standard sites (MB/B/DB buccal, ML/L/DL lingual). **Clinical attachment level (CAL = PD + gingival margin)**, recession, and whole-mouth **%BOP** are derived (never stored). A minimal per-site input on the selected-tooth panel authors the data with a live CAL/%BOP read-out; the polished perio-chart grid follows in a later release. First sub-project of the periodontal-parameters arc.
- **Per-site FHIR export** for periodontal data — one periodontal-panel `Observation` (LOINC `74029-0`) per charted tooth, with per-site components for PD (`32910-2`), recession (`32911-0`), CAL (`32912-8`), and BOP; the tooth+probe-site qualifier is carried R4-conformantly via HL7's `component.bodySite` backport extension. SNOMED coding for periodontal findings is deferred (LOINC-primary for now); FHIR *import* of perio is deferred (it round-trips through the JSON payload).
- Public API: `setPerioSite()`, `getToothPerio()`, `getToothCal()`, `getPerioSummary()`, `getPerioChart()`. Payload version **2.12** (additive — a case with no perio data is byte-identical apart from the version bump). Dual-state aware: perio participates in the status/plan charts and the status→plan diff.

## [1.33.0] - 2026-07-11
### Added
- **Proposed styling** in Plan mode: any finding the plan *adds* relative to the current status (a planned crown, extraction, orthodontic movement, prosthesis, etc.) now renders with a distinct **dashed, tinted "proposed" outline**, so the plan chart reads as intent rather than fact. Findings unchanged from the status render solid as usual; a finding the plan *removes* simply doesn't appear. A small **"dashed = proposed" legend** shows in the chart card while Plan mode is active. Completes the round-2 Status/Plan split (after 1.31.0's dual-state core and 1.32.0's diff box).
- Render in **Status mode is byte-identical** to before — the proposed treatment runs only in Plan mode, through a non-fingerprinted style channel, and is fully reset when switching back to Status. No payload/FHIR change.

## [1.32.0] - 2026-07-11
### Added
- Status → Plan **diff** and a **"What changes"** box under the Tooth-information panel. When a plan differs from the current status, the box lists every difference per tooth and per treatment axis (presence, tooth substrate, restoration, prosthesis, planned crown, orthodontics, pulp/endo, apical) as a `tooth: axis  from → to` line, reusing the same human-readable labels the tooltip and whole-mouth summary already use. The box is hidden whenever no plan exists or the plan is identical to the status, and refreshes live as either chart is edited.
- New `getPlanChanges()` public API returning the structured status→plan diff (`{ toothNo, axis, from, to }[]`); the same list is now exposed on `getOdontogramSummary()` as `plannedChanges`. Render is byte-identical — the diff is a pure read-only comparison of the two charts. Second sub-project of the Status/Plan split (after 1.31.0's dual-state core).

## [1.31.0] - 2026-07-11
### Added
- Status ↔ Plan chart split: the chart now holds a separate current-**status** and a **plan** (intended post-treatment) state, switched by a `Status | Plan` toggle in the chart header (`#chartModeToggle`, with a `.plan-mode` visual cue on the chart card). The plan chart is lazily initialized as a deep copy of the status chart the first time plan mode is entered; later switches reuse whatever is already in the plan chart. Render is byte-identical to the single-chart render — the toggle only changes which chart is drawn.
- Per-state public API: `getChartMode()` / `setChartMode(mode)` to read/switch the active chart, and `getStatusChart()` / `getPlanChart()` / `setPlanChart(payload)` to read or write either chart's payload independently of which one is currently active. The existing single-state export (`exportStatus`/`exportFhir`) and import stay status-primary — they always target `charts.status`, not the active chart.
- The JSON export gains an additive `plan` section, emitted only when the plan chart has been initialized and differs from the status chart; payload version bumped to **2.11** (imports still accept legacy 1.4 through 2.10 and migrate automatically). A status-only case (the overwhelming majority) stays byte-identical apart from the version bump.
- Note: a diff / "what changes" summary between status and plan, and plan-specific rendering (e.g. planned orthodontic movement), are not part of this release and follow in later releases.

## [1.30.0] - 2026-07-11
### Fixed
- Peri-implant status (mucositis / peri-implantitis mild / moderate / severe) is now written to the exported chart. It was authored, rendered, summarized, and read back on import, but was omitted from `serializeState()`, so it was silently lost on JSON and FHIR export → import. It now round-trips like every other clinical axis (no payload-version change — additive and backward-compatible within 2.10).
### Changed
- Comprehensive documentation refresh. The README (English + all supported UI languages) now covers every clinical axis and setting added since v1.13 — pulp / apical diagnosis (with practical-Latin subtypes), root resorption, peri-implant status, the caries state-machine (ICDAS depth, CARS secondary caries, root caries, radiographic depth), per-surface filling defects, typed tooth wear, discoloration, per-tooth orthodontics, position-aware surface notation, the two-axis restoration model with removable prosthetics and multi-tooth bridge spans, and the tabbed Settings modal. The Status Export/Import field reference and payload version (2.10) are brought current, and the generated API reference (TypeDoc) is regenerated.

## [1.29.0] - 2026-07-11
### Fixed
- Changing the pulp-detail level (Settings) now live-refreshes the whole-mouth summary and per-tooth tooltips (previously stayed stale, showing the old Latin/AAE wording until the next tooth edit).
- Crown-leakage ("Marginal leakage") no longer shows in the tooltip or whole-mouth summary once a tooth's restoration control is hidden (radix/milktooth/extraction/under-gum) or its restoration is cleared — the summary gate now matches the `#crownLeakageRow` control's own visibility gate (`!restorationRowHidden(state)` AND `restorationType` crown/bridge) exactly, including for stale crown/bridge payloads reached via import/hydrate.
- Lower-arch bridge connector saddle bar position corrected (`SADDLE_Y_FRACTION_LOWER` 0.28 → 0.19).

## [1.28.0] - 2026-07-11
### Added
- Position-aware surface notation: caries/filling surface letters and labels now read incisal/labial/palatal on the relevant tooth positions (occlusal → incisal on anteriors; buccal → labial on anteriors; lingual → palatal on upper teeth, lingual on lower teeth), controlled by a new Settings → Tooth details "Surface notation" setting (simple / full, default full). Applies to the whole-mouth summary and to both the caries and filling-defect surface pickers (letter + caption).
- A filling-defect hint note on the Fillings card (e.g. "36 has a filling defect recorded."), parallel to the existing subcaries hint note.
### Changed
- The filling-defect popup's option list now stacks vertically (previously horizontal), matching the caries-depth popup layout.
- Summary and surface-picker letters now default to the anatomically-specific ("full") notation instead of the generic B/O/L set.

## [1.27.0] - 2026-07-11
### Fixed
- Implants and missing/gap teeth once again offer their full restoration/attachment picker: crown/bridge + healing-abutment/locator/locator-denture/bar/bar-denture on an implant; bridge-pontic + removable-partial/removable-full on a missing/gap tooth.
- Restoration row is now hidden on a `radix` substrate tooth (no restoration can be authored on a root remnant).
- Mobility control is now hidden on implant teeth.
- Bridge teeth render both the crown cap AND the saddle connector (previously the connector only).
- Bridge overlay connectors are now arch-aware, fixing a lower-arch misalignment (mirrored saddle-Y geometry for the lower arch).
- Adding a bridge via a Statuses preset now triggers the overlay recompute, so the connector renders immediately instead of requiring a follow-up edit.
- The periapical-inflammation modifier toggle now shows only on missing/extraction-socket teeth (hidden on present teeth and on implants, where `apicalDx`/`periImplant` already drive the periapical/peri-implant glyph).
- Filling defects are now explicitly labeled in the whole-mouth Fillings summary line, matching how secondary caries is labeled on the Caries line.
### Added
- Settings → new "Panels" tab: independently toggle the Statuses and Orthodontics whole-mouth panel visibility.
- The Caries and Secondary-caries settings tabs are merged into one "Caries" tab, with the CARS (secondary-caries) control moved above Radiographic depth.
### Note
- The tooth SVG assets were refreshed alongside this release (unified front dimensions + occlusal ortho-bracket/ring, SVG version 2.5.0) — byte-identical render, no functional change.

## [1.26.0] - 2026-07-11
### Added
- Per-tooth orthodontic charting: appliance (bracket/band), drift (mesial/distal), vertical movement (extrusion/intrusion), and rotation, reusing the dormant v2.5.0 ortho artwork (no new SVG). Shown on the chart, in the tooltip, and a new whole-mouth "Orthodontics" summary section.
### Migration
- Payload version 2.10 (imports 1.4–2.9 accepted). Additive — legacy charts carry no orthodontic findings.

## [1.25.0] - 2026-07-11
### Changed
- Tooth wear controls now sit on separate rows with the "Planned extraction" toggle below them (previously overflowed the panel).
### Added
- Settings → new "Tooth details" tab: a simple/complex detail level for tooth wear and for discoloration. Simple mode shows a yes/no toggle per finding (wear on → attrition/abrasion, discoloration on → other); complex mode (default) keeps the type/cause dropdowns. The stored value is preserved when switching levels.

## [1.24.0] - 2026-07-11
### Added
- Tooth discoloration: record a discolored natural crown by cause (tetracycline, fluorosis, non-vital darkening, extrinsic staining, or other/unknown) on permanent and milk teeth. The chart tints the crown a representative colour; shown in the tooltip and a new whole-mouth "Discoloration" summary section. Completes the surface & structural conditions set (filling defect, wear, discoloration).
### Migration
- Payload version 2.9 (imports 1.4–2.8 accepted). Additive — legacy charts carry no discoloration.

## [1.23.0] - 2026-07-11
### Changed
- Tooth wear is now recorded by clinical type per location: an incisal/occlusal wear type (attrition / erosion) and a cervical wear type (abrasion / abfraction / erosion), replacing the two on/off wear flags. Shown in the tooltip and a new whole-mouth "Wear" summary section.
### Migration
- Payload version 2.8 (imports 1.4–2.7 accepted). A legacy edge-wear flag becomes attrition; a legacy cervical-wear flag becomes abrasion. The chart rendering is unchanged for migrated data.

## [1.22.0] - 2026-07-11
### Added
- Per-surface filling defects for direct restorations: mark a filled surface as having a marginal defect, fracture/chip, or wear (independent of recurrent caries). Authored via a per-surface indicator on the Fillings card; shown in the tooltip and the whole-mouth summary; rendered on the chart.
### Migration
- Payload version 2.7 (imports 1.4–2.6 accepted). Additive — legacy charts carry no filling defects.

## [1.21.0] - 2026-07-11
### Added
- The per-tooth tooltip and the whole-mouth summary panel now surface the full set of clinical findings added since v1.16: pulp diagnosis, apical diagnosis (+ lesion subtype), root resorption, peri-implant status, graded root caries, calculus, crown marginal leakage, fracture, contact loss, and bruxism wear. A new "Diagnoses" section groups the pulp/apical/resorption/peri-implant findings; caries carries a coarse severity qualifier (superficial/moderate/deep).

## [1.20.0] - 2026-07-11
### Added
- Peri-implant status axis for implants: peri-implant health / mucositis / peri-implantitis with graded (mild/moderate/severe) crestal bone loss, shown as a dedicated selector on implants.
### Changed
- Implants no longer render the (clinically incorrect) periapical lesion glyph; their inflammation is expressed through the new peri-implant axis. Missing/extraction-socket teeth are unaffected.
- Removed the ad-hoc "Peri-implantitis" relabel of the periodontal-modifier checkbox (superseded by the dedicated axis).
### Migration
- Payload version 2.6 (imports 1.4–2.5 accepted). On import, an implant that carried the inflammation or periodontal modifier becomes peri-implant mucositis (no bone-loss grade is invented).

## [1.19.0] - 2026-07-11

### Changed
- **Merged Pulp/Endo status selector**: the endodontic-treatment (`endo`) and pulp-diagnosis (`pulpDx`) pickers are now one control; a root-treated tooth (`endo != none`) no longer carries a vital pulp diagnosis — the two fields are mutually exclusive, and on such a tooth `pulpDx` is normalized to `normal` with the diseased-pulp glyph suppressed.
- **Merged "Root and periodontium" card**: the separate "Root" and "Periodontium and inflammations" panels are consolidated into a single card.
- **Periapical lesion subtype reduced to granuloma/cyst**: the redundant "abscess" subtype is dropped (it is already covered by the apical diagnosis); the subtype selector (`none` / `granuloma` / `cyst`) is now shown only under symptomatic or asymptomatic apical periodontitis.
- **Reversible pulpitis** now renders a reduced pulp glyph.
- **Retired the duplicate "periapical inflammation" toggle** on present teeth; the apical diagnosis alone drives the periapical glyph.

### Migration
- JSON/FHIR export payload version bumped to **2.5**; imports still accept legacy 1.4–2.4 payloads and migrate them automatically. On import, a treated tooth's pulp diagnosis is normalized to `normal`, and a legacy `abscess` periapical-lesion subtype is dropped — folded into the apical diagnosis when the tooth carries the inflammation modifier, otherwise cleared, since the apical diagnosis already covers abscess.

## [1.18.0] - 2026-07-11

### Added
- **CARS 0–6 score names**: the secondary-caries picker now shows descriptive ICDAS-based names (Sound, First visual change in enamel, Distinct visual change in enamel, Localized enamel breakdown, Underlying dentin shadow, Distinct cavity, Extensive cavity) instead of raw numbers.
- **Root-caries severity opacity**: the `caries-root` artwork layer now renders at an opacity driven by `rootCaries` (`active` 0.5 / `arrested` 0.7 / `active-cavitated` full), instead of a flat opacity regardless of severity.
- **Fillings-panel subcaries summary line**: a line below the filling controls lists any selected tooth with recurrent (subcaries) caries and its surfaces, e.g. "36 (O) has subcaries set on its filling."
- **Anterior "incisal" surface label**: incisors and canines now label their occlusal surface "incisal" throughout the UI (picker, popup, summaries/tooltips); the stored surface key is unchanged (`occlusal`).
- **Contextual per-surface caries popup**: the surface-depth popup now shows only the severity group relevant to the surface's current state (the primary ICDAS-depth group on an unfilled surface, the CARS group on a filled one), instead of always showing both.

### Changed
- **Unified caries severity field**: the separate SP5 ICDAS-depth (`cariesDepths`) and CARS (`secondaryCaries`) fields are replaced by a single per-surface `cariesSeverity` (0–6), read as ICDAS depth on a primary (unfilled) surface and as a CARS score on a recurrent (filled) one. JSON/FHIR export payload version bumped to **2.4**; imports still accept legacy 1.4, 2.0, 2.1, 2.2, and 2.3 payloads and migrate them automatically.

### Fixed
- **Caries/subcaries is now a proper per-surface state machine**: recurrent caries renders the `subcaries-{surface}` layer at the surface's CARS severity and is no longer settable alongside primary caries on the same surface — a surface is always exactly one of primary caries, recurrent (subcaries), or sound, eliminating the previous ambiguity where both a `caries-{surface}` and a derived recurrent state could coexist.

## [1.17.0] - 2026-07-11

### Added
- **Root caries** clinical axis (`rootCaries`): none / active / arrested / active-cavitated — wires the previously dormant `caries-root` artwork layer on a present tooth's main-view templates.
- **Stored secondary (recurrent) caries score** (`secondaryCaries`): a per-surface CARS 0–6 score, rendered as the `subcaries-{surface}` layer's opacity (`0.30 + (score-1)/5 × 0.70`) — replaces the old render-time derivation from `caries ∩ fillingSurfaceMaterials`.
- **Radiographic caries depth** (`radiographicDepth`): a per-surface none / E1 / E2 / D1 / D2 / D3 finding, independent of the visual ICDAS depth scale — surfaced as a `data-radio` badge attribute on the surface indicator, and round-trips through FHIR via its own `radiographic-caries-depth` Observation.
- **Three caries granularity settings** (`secondaryCariesMode`, `rootCariesMode`, `radiographicDepthMode`) plus `cariesDepthEnabled`, letting the picker UI collapse each scale to a simpler view without losing the underlying stored value.
- **Tabbed Settings modal** (General / Caries / Secondary caries / Pulpa / Notes), replacing the previous flat settings dropdown.

### Changed
- JSON export payload bumped to **version 2.3**; imports still accept legacy 1.4, 2.0, 2.1, and 2.2 payloads and migrate them automatically (a migrated `caries ∩ fillingSurfaceMaterials` surface is promoted to the canonical "moderate" `secondaryCaries` score of 3, unless a stored score is already present).
- Secondary (recurrent) caries is now a **stored, scored** clinical finding (`secondaryCaries`), not derived at render/summary time from `caries ∩ fillingSurfaceMaterials`.

## [1.16.0] - 2026-07-11

### Added
- **AAE pulp diagnosis** clinical axis (`pulpDx`): normal / reversible pulpitis / irreversible pulpitis / necrosis — replaces the retired `pulpInflam` boolean, with a byte-identical SVG render for the migrated "inflamed pulp" case (on both permanent and milk-tooth branches).
- **Practical-Latin pulp subtypes** (`pulpLatin`): pulpa sana, hyperaemia pulpae, pulpitis acuta serosa/purulenta, pulpitis chronica clausa/ulcerosa/hyperplastica, necrosis pulpae, gangraena pulpae — surfaced through a new 3-level **pulp detail setting** (`pulpDetailLevel`: `simple` / `aae` / `latin`, default `aae`) that collapses the pulp picker to the appropriate vocabulary; `getPulpDetailLevel()`/`setPulpDetailLevel()` public API.
- **Apical diagnosis** clinical axis (`apicalDx`): normal / symptomatic apical periodontitis / asymptomatic apical periodontitis / acute apical abscess / chronic apical abscess / condensing osteitis — now drives the periapical glyph directly on a present tooth.
- **Root resorption type** (`resorptionType`): internal / external-cervical — replaces the retired `rootResorption` boolean, with a byte-identical SVG render (including the `inflammationHome` z-order lift when combined with an apical diagnosis).

### Changed
- JSON export payload bumped to **version 2.2**; imports still accept legacy 1.4, 2.0, and 2.1 payloads and migrate them automatically (`pulpInflam` → `pulpDx`, `rootResorption` → `resorptionType`, `mods.inflammation`/`periapicalType` → `apicalDx`).
- The periapical glyph is now driven by the `apicalDx` diagnosis axis, decoupled from the `mods.inflammation` modifier (existing `mods.inflammation` payloads still migrate to an equivalent `apicalDx` value; render is byte-identical for migrated states).
- The legacy `pulpInflam` and `rootResorption` boolean clinical axes are retired from the live state model (kept only as a read-only input-side migration path for legacy payloads).

## [1.15.0] - 2026-07-11

### Added
- New **`prosthesis`** clinical axis (healing-abutment / locator / locator-denture / bar / bar-denture / removable-partial / removable-full), orthogonal to `restorationType`×`restorationMaterial`, surfaced with a "Kivehető:" prefix in the combined restoration dropdown. Covers implant attachments (healing abutment, locator, bar, with or without an overdenture) and tooth-supported removable partial/full dentures — replacing the legacy `crownMaterial`/`bridgeUnit` attachment and removable values field-for-field (byte-identical render).
- **Implant fixed crowns** now join the `restorationType`×`restorationMaterial` model: implants are no longer gated away from crown/bridge restoration options, and render via composition (`{material}-{type}` layers) plus an implant connector layer, with `metal` migrating to `metal-ceramic` for implants too.
- Multi-tooth **bridge-span overlay**: consecutive bridge teeth (`restorationType: "bridge"` or `bridgePillar`) within one arch now render a single continuous gum-line saddle across the inter-tooth gaps, drawn as an engine-owned `<svg>` over the tooth grid. The overlay is purely presentational (derives spans from existing tooth state; no new state field), repositions on resize, and is included in SVG/PNG/JPG export.
- **Crown marginal-leakage toggle**: a new `crownLeakage` boolean clinical axis + tooth-editor checkbox, shown only for a crown or bridge restoration, activating the previously dormant `crown-leakage` artwork layer. Round-trips through FHIR export/import (`crown-leakage` finding) like any other boolean axis.

### Changed
- JSON export payload bumped to **version 2.1** (adds `prosthesis`, drops `crownMaterial`/`bridgeUnit`); imports still accept legacy 1.4 and 2.0 payloads and migrate them automatically (implant `crownMaterial` fixed crowns → `restorationType`+material; attachment/removable `crownMaterial`/`bridgeUnit` values → `prosthesis`).
- FHIR export now emits a `prosthesis` coding in place of the dropped attachment/removable `crown-material`/`bridge-unit` codings, restoring round-trip fidelity for implant attachments (locator/bar/healing-abutment) that SP3a had dropped from FHIR; implant crowns round-trip via the existing `restoration-type`/`restoration-material` codings.
- The legacy `crownMaterial`/`bridgeUnit` fields are fully retired from state, serialization, and the value-map registry (kept only as a read-only input-side migration path for legacy payloads).

### Fixed
- **Invalid restoration type/material combinations are now corrected on import**: a hand-edited or imported payload that pairs a restoration type with a material it doesn't support (e.g. an inlay in metal) is coerced to that type's first valid material (or dropped to no restoration if the type itself carries none), and a warning is surfaced — instead of silently persisting a combination the renderer would have drawn nothing for.
- **Implant fixed crowns from 2.0-format payloads are no longer silently dropped on import**: an implant crown serialized by an intermediate build as `{restorationType:"none", crownMaterial:<material>}` now correctly folds into `restorationType:"crown"` + that material (with `metal` → `metal-ceramic`), instead of vanishing.
- The combined restoration dropdown now actually lists the **"Kivehető:" (removable) `prosthesis` entries** (implant attachments for an implant tooth; removable partial/full dentures for a gap) and writes the `prosthesis` axis when one is chosen — previously only the "Fix:" half was wired and the removable prefix was unused.
- Selecting a "Kivehető:" prosthesis or a fixed restoration now keeps the two axes mutually exclusive (a tooth has **either** a fixed restoration **or** a prosthesis); import also enforces this coherence (restoration wins if a crafted payload sets both).
- **Stale `crownLeakage` is now cleared** when a restoration changes away from crown/bridge, preventing an orphaned `crown-leakage` finding on a non-crown tooth.

## [1.14.0] - 2026-07-11

### Added
- Two-dimensional restoration model: `restorationType` (crown/inlay/onlay/veneer/bridge) × `restorationMaterial` (e.max/gold/gradia/zirconia/metal/metal-ceramic/telescope/temporary), replacing the flat `crownMaterial` enum as the clinical axis.
- New `toothSubstrate` axis (natural/radix/broken/crownprep) describing the tooth's underlying structure, independent of any restoration placed on it.
- Gold, Gradia, and metal-ceramic (PFM) restoration materials, and inlay/onlay/veneer restoration types, wired from the previously dormant v2.5 artwork into charting.
- Combined, low-click restoration dropdown (type × material in a single control) in the tooth editor.
- Groundwork for crown-marginal-leakage findings (new axis values only; UI is not wired yet — deferred to a later stage).

### Changed
- Legacy `metal` crowns and bridges now migrate to `metal-ceramic` (PFM) on load; the pre-existing full-cast look is now the distinct `metal` restoration material.
- JSON export payload bumped to **version 2.0**; imports still accept legacy 1.4 payloads and migrate them automatically.
- FHIR export now emits `restoration-type` / `restoration-material` / `tooth-substrate` codings in place of the old `crown-material` coding.

### Removed
- The flat `crownMaterial` enum as a clinical axis (a legacy field of the same name is retained internally only to drive implant-attachment rendering, per the migration plan).

## [1.13.0] - 2026-07-11

### Changed
- Internal architecture: FHIR export/import, value validation, SVG clear-set + boolean-flag layer activation, and the stable UI option lists are now generated from a single declarative clinical-axis registry (`src/registry/`) instead of scattered ad-hoc maps. Behavior-preserving — the JSON payload (version 1.4) and FHIR output are byte-identical to 1.12.0, guarded by frozen parity goldens.

### Removed
- Dead code orphaned by the registry migration (unused SVG-group helpers, duplicated dependency literals, superseded `GROUPS` layer lists).

## [1.12.0] - 2026-07-11

### Changed
- Updated tooth SVG assets to artwork version 2.5.0 (new dental-material, orthodontic, planning, root-fracture, filling-defect and root-caries layers added as dormant layers; not yet wired into charting — see the architecture-constitution spec).

### Fixed
- Corrected the `inicisal` → `incisal` broken-crown layer-id typo across the engine and SVG assets.
- Fixed the `prosthesis-bridge-connector` → `prosthesis-connector` id in `16_occl.svg` so the removable-prosthesis connector renders in the occlusal view.

## [1.11.1] - 2026-07-10

Documentation accuracy and FHIR value-map consistency.

### Fixed
- Corrected the HL7 FHIR export claim in every README language variant (including
  the new pt-BR) and the CHANGELOG: the export emits local + ISO 3950 (permanent
  dentition) codings — SNOMED CT is not yet emitted (mapping planned). Aligned the
  `src/fhir/codesystems.ts` comments accordingly.

### Changed
- FHIR export: added the `crownprep` ("Prepared for crown") crown material to the
  local value map so it exports with a proper display; removed the obsolete
  `tooth-crownprep` tooth-selection value (it is now a crown material, not a base type).
- Extended the FHIR value-map test to cover `periapicalType`.
- `package.json` — version 1.11.0 → 1.11.1.

## [1.11.0] - 2026-07-10

Brazilian Portuguese (pt-BR) UI language.

### Added
- **Brazilian Portuguese (`pt-br`)** as a 9th UI language: full translation of every i18n key in `src/i18n/translations.ts`, added to the topbar language switcher (`LANGUAGE_OPTIONS` in `src/App.tsx`) and to the `Language` type. Localized `language.pt-br` display name added to all existing languages.
- New `lang/README-pt-br.md` (translated from the English README); the 🇧🇷 Português (BR) entry added to every README language switcher.

### Changed
- `package.json` — version 1.10.0 → 1.11.0.
- README language lists and API docs updated from `HU/EN/DE/ES/IT/SK/PL/RU` to include `PT-BR` across all languages.

## [1.10.0] - 2026-07-03

Tooth-information panel, dynamic subtitle, crown-prep type, SVG/z-order fixes, and a multilingual README overhaul.

### Added
- **Tooth information panel** — live textual summary of the whole chart: tooth counts, present/missing lists, and Caries (incl. secondary) / Fillings / Root canals / Prosthetics / Implants (only when present) / periodontal status. Shown by default; toggleable in the Settings menu. Plural-aware phrasing per language; refreshes live.
- New public API: `getOdontogramSummary()` (structured, localized summary) and `onStateChange(callback)` (subscribe to state changes; returns an unsubscribe function).
- Dynamic topbar subtitle reflecting the current language, numbering system, and light/dark mode.
- `crownprep` ("Prepared for crown") as a permanent-tooth crown material — moved from the Base dropdown into the Crown dropdown; mirrors the "broken" crown behavior and renders the crown-prep layer. Crown list reordered with `radix` first; default stays `natural` (Full crown).
- Standalone per-language README files under `lang/` (de, hu, it, sk, pl, ru); `README.md` keeps English + Spanish with a language switcher.
- ~40 new i18n keys × 8 languages (tooth-info panel, dynamic subtitle, implants, crown-prep label reuse).

### Changed
- Renamed the app to **React Advanced Odontogram** (from "…Editor Modul") across all languages.
- Re-normalized the tooth 14 SVG to the current layer format (typed periapical glyphs, calculus, subcaries, resorption, fissure sealing).
- Refined the Hungarian endodontic wording to precise clinical terms.
- CHANGELOG brought up to date (1.5.0–1.10.0); README rigorously reviewed to match current behavior.
- `package.json` — version 1.9.0 → 1.10.0.

### Fixed
- Global visibility toggles (wisdom/occlusal/bone/pulp/edentulous) and card collapse now use delegated listeners, so they survive React StrictMode's double mount instead of cancelling themselves out — this also restored the periodontal/periapical inflammation buttons.
- Inflammation glyph z-order: when `endo-resection` and/or `endo-resorption` is active together with an inflammation glyph, the inflammation group is lifted above the tooth group (keeping the lower-tooth mirror transform) so the glyph stays visible.
- Calculus row spacing in its default state; no tooth-base gloss on broken/radix crowns.

## [1.9.0] - 2026-07-01

Unified topbar icon row and optional ICDAS II caries scoring.

### Added
- Unified topbar icon row with a Settings menu (numbering, notes, ICDAS, tooth information).
- Optional **ICDAS II** per-surface caries scoring (0–6) via the `enableIcdas` prop / Settings toggle, with a numeric badge on scored surfaces; included in FHIR export.

### Changed
- Consolidated the topbar controls (intro, language, dark mode, settings, export, import) into a single icon row.

## [1.8.0] - 2026-06-30

Clinical marking layers, native SVG export, and per-surface caries depth.

### Added
- Clinical marking layers (v2.1.4 tooth SVGs): calculus, root resorption, secondary (recurrent) caries, and typed periapical lesions (granuloma / cyst / abscess).
- Per-surface caries depth (superficial / dentin / deep) with a depth selector and popup.
- Native SVG export of the chart; PNG/JPG now rasterize from the vector SVG.

### Fixed
- Lesion type options and filling cross size; clearer note icon; persistent note icon after tooth-number refresh; calculus toggle id collision.

## [1.7.0] - 2026-06-23

Export/Import dropdowns, FHIR import, progress overlay, intro tour, and periapical lesion types.

### Added
- Consolidated Export dropdown (Status JSON / FHIR / PNG / JPG) and an Import dropdown with status/FHIR routing.
- HL7 FHIR R4 import — parse self-produced FHIR Bundles back into chart state (round-trip).
- Phased progress overlay during image export.
- 12-step interactive intro tour.
- Periapical lesion entity type (granuloma / cyst / abscess).

## [1.6.0] - 2026-06-20

Cross-surface selection UI, mixed fillings, and PNG/JPG export.

### Added
- Cross/plus surface selection UI (B/M/O/D/L) for caries and fillings.
- Per-surface restoration materials (mixed fillings, e.g. buccal amalgam + distal composite); JSON schema 1.4 + FHIR support.
- Engine PNG/JPG export of the odontogram.

### Fixed
- Molar filters now include all molars; hide `tooth-base-beauty` gloss on implants.

## [1.5.0] - 2026-06-14

HL7 FHIR R4 export, MIT license, and English default language.

### Added
- **HL7 FHIR R4 export** — a collection Bundle of per-tooth Observations, ISO 3950 tooth coding for permanent dentition, and a local code system (SNOMED CT mapping planned).
- MIT LICENSE file (resolves #7).

### Changed
- Default UI language set to English.
- README completed with FHIR export documentation.

## [1.4.2] - 2026-03-22

Per-tooth notes with double-click editor, label icons, and JSON export/import.

### Added
- **Per-tooth notes system**
  - `note` field added to tooth state model (string, empty by default)
  - Double-click a tooth tile to open the note editor popover
  - Note editor positioned near the tooth tile with viewport clamping
  - Save and Delete buttons in the popover
  - Note icon (📝) displayed next to the tooth number in label cells
  - Note text included in hover tooltips with 📝 prefix
  - Notes included in JSON export/import (optional field, only when non-empty)
  - Touch support: "Note" button added to the zoom popover on touch devices
  - Read-only mode guard: note editor does not open in read-only mode
- New `enableNotes` prop on the `App` component (default `false` — opt-in)
- New `setNotesEnabled(value)` / `getNotesEnabled()` exported API functions
- 4 new i18n keys (`note.title`, `note.save`, `note.delete`, `note.placeholder`) × 8 languages = 32 new translations
- 2 new tests in `a11y.test.ts` for note i18n validation — total 163 tests across 9 files

### Changed
- JSON export/import version bumped from 1.2 to 1.3 (backward compatible — `note` field is optional)
- `src/odontogram.ts` — `note` in `defaultState()`/`serializeState()`/`hydrateState()`, `showNoteEditor()`/`hideNoteEditor()` functions, `dblclick` handler in `addTile()`, note button in zoom popover, `updateToothLabelNoteIcon()`, label icon refresh on import
- `src/App.tsx` — `enableNotes` prop, `setNotesEnabled`/`getNotesEnabled` imports and exports, sync useEffect
- `src/index.css` — note editor popover styles (`.odon-note-popover`, `.odon-note-backdrop`, `.odon-note-textarea`), note icon in label cells (`.tooth-note-icon`), dark mode overrides
- `src/i18n/translations.ts` — 32 new translation entries (4 keys × 8 languages)
- `src/__tests__/App.test.tsx` — mock updates for `setNotesEnabled`/`getNotesEnabled`
- `package.json` — version 1.4.1 → 1.4.2

## [1.4.1] - 2026-03-12

Keyboard accessibility (WCAG), read-only mode, and selection animations.

### Added
- **Keyboard accessibility (WCAG compliance)**
  - ARIA `listbox`/`option` roles on tooth grid and tiles
  - `aria-selected` attribute synced with selection state
  - `aria-multiselectable="true"` on the grid container
  - `aria-hidden="true"` and `tabindex="-1"` on decorative label rows
  - Enter/Space to toggle tooth selection
  - Arrow key navigation (Left/Right within row, Up/Down between upper/lower arches)
  - Escape to clear selection
  - `:focus-visible` outline styles in both light and dark mode
  - Wisdom teeth get `tabindex="-1"` and `aria-hidden` when hidden
- **Read-only mode**
  - New `readOnly` prop on the `App` component
  - New `setReadOnly(value)` / `getReadOnly()` exported API functions
  - When active: all click, touch, and keyboard interactions are disabled
  - Control panel is dimmed (`opacity: 0.5`, `pointer-events: none`)
  - Tooth tiles become non-interactive with `pointer-events: none`
  - All tiles get `tabindex="-1"` to remove from tab order
  - Useful for print, report, and view-only use cases
- **Selection animations**
  - Pulsing dashed border via `::after` pseudo-element (`odon-dash-pulse` keyframes)
  - Glowing `drop-shadow` effect on selected tooth SVGs (`odon-glow-pulse` keyframes)
  - Smooth `.25s ease` transitions for selection/deselection
  - Full dark mode support with separate keyframes (`odon-dash-pulse-dark`, `odon-glow-pulse-dark`)
  - `prefers-reduced-motion: reduce` support — static styles for motion-sensitive users
- New `readOnly.label` i18n key in all 8 languages (HU/EN/DE/ES/IT/SK/PL/RU)
- 7 new tests in `a11y.test.ts` — total 161 tests across 9 files

### Changed
- `src/odontogram.ts` — added `readOnly` state, `onToothKeydown()` handler, `navigateToTooth()` navigation, ARIA attributes in `addTile()`/`addLabelRow()`/`buildGrid()`/`updateSelectionUI()`/`updateToothTileVisibility()`, read-only guards in event handlers
- `src/App.tsx` — new `readOnly` prop, `setReadOnly`/`getReadOnly` imports and exports, sync useEffect
- `src/index.css` — selection animation keyframes and styles, focus-visible styles, read-only mode styles, dark mode overrides, prefers-reduced-motion media query
- `src/i18n/translations.ts` — 1 new key × 8 languages = 8 new translations
- `src/__tests__/App.test.tsx` — mock updates for `setReadOnly`/`getReadOnly`
- `package.json` — version 1.4.0 → 1.4.1

## [1.4.0] - 2026-03-10

Mobile touch UX interactions and custom SVG plugin system.

### Added
- **Mobile touch UX** (touch interactions)
  - Tap-to-zoom — touching a tooth displays a magnified SVG popover
  - Long-press (500ms) — context menu with tooth status summary
  - Pinch-to-zoom — two-finger zoom gesture on the tooth chart
  - Arch toggle navigation — switch between upper/lower arches on screens ≤600px
  - WCAG 44px touch targets via `@media (pointer: coarse)` media query
  - `touch-action: none` for precise gesture handling
  - 14 new i18n keys × 8 languages = 112 new translations (touch.zoom.*, touch.ctx.*, touch.arch.*, chart.hint.touch)
- **Custom SVG Plugin system** (`OdontogramPlugin`)
  - `OdontogramPlugin` type: `id`, `label`, `layer`, `renderSvg()`, optional `panelSection`
  - 3 layer priorities: `base` (z=0), `restoration` (z=3), `overlay` (z=6)
  - Plugin SVG injection into tooth `<g>` elements with z-index ordering
  - Per-tooth `customStates: Record<string, unknown>` for plugin data storage
  - State tooltip: displays all active statuses on tooth tiles
  - State validation with 5 rules — localized warnings for incompatible state combinations
  - JSON export/import version 1.1 → 1.2, with `customStates` support
  - 5 new warning keys × 8 languages = 40 new translations (warn.endoOnMissing, warn.fillingOnMissing, warn.crownReplaceNoCrown, warn.cariesOnMissing, warn.pillarNoCrown)
- 4 new public API functions: `registerPlugins()`, `setPluginState()`, `getPluginState()`, `getToothStateSummary()`
- New `plugins` prop on the `App` component
- `src/plugin.ts` — plugin type definitions (`OdontogramPlugin`, `PluginLayer`, `getQuadrant()`, `LAYER_Z`)
- 26 new tests in 2 files — total 154 tests in 8 files
  - `touch.test.ts` — 10 tests: touch i18n keys, placeholders, consistency
  - `plugin.test.ts` — 16 tests: `getQuadrant()`, `LAYER_Z`, plugin type, warning i18n keys
- `.warning-item` CSS styles (light + dark mode) for state validation warnings

### Changed
- `src/odontogram.ts` — touch event handlers, plugin overlay system, state tooltip, validation, JSON version 1.2
- `src/App.tsx` — `plugins` prop, plugin API exports (`registerPlugins`, `setPluginState`, `getPluginState`, `getToothStateSummary`)
- `src/i18n/translations.ts` — 152 new translation entries (14 touch + 5 warning keys × 8 languages), total 190+ keys per language
- `src/index.css` — touch UI styles (zoom popover, context menu, pinch zoom, arch toggle, WCAG targets) and warning styles
- `src/__tests__/App.test.tsx` — mock updates for new API exports
- `package.json` — version 1.3.0 → 1.4.0
- README.md — all 4 languages (EN/DE/ES/HU) updated with mobile UX and plugin system documentation

## [1.3.0] - 2026-03-09

Automated testing, API documentation, and custom theme configuration.

### Added
- **Vitest testing framework** — 128 tests in 6 files, full coverage of the public API
  - `numbering.test.ts` — FDI/Universal/Palmer conversion for all 32 adult + 20 deciduous teeth, edge cases
  - `translations.test.ts` — key consistency across all 8 languages, empty value checks, placeholder validation
  - `status_extras.test.ts` — 21 preset structure validations (arches, materials, teeth, overlaps)
  - `useI18n.test.ts` — `t()` translation function, language switching, listener system
  - `App.test.tsx` — rendering, controlled/standalone mode, dark mode, dropdowns
  - `theme.test.ts` — CSS custom property application, null/undefined handling
- **TypeDoc API documentation** — JSDoc comments on all exported types and functions
  - `typedoc.json` configuration with GitHub Pages support
  - `npm run docs` script to generate `docs/` directory
- **Theme configuration system** (`OdontogramThemeConfig`)
  - 8 color properties: `background`, `panel`, `card`, `text`, `muted`, `line`, `accent`, `accent2`
  - CSS custom properties (`--odon-*`) with fallback system — works with both Tailwind and vanilla CSS projects
  - New `themeConfig` prop on the `App` component
  - `applyThemeConfig()` utility function for runtime color overrides
  - Dark mode and theme config are fully compatible
- New npm scripts: `test`, `test:watch`, `test:coverage`, `docs`

### Changed
- `src/App.tsx` — new `themeConfig` prop, `OdontogramThemeConfig` export, `.odontogram-root` wrapper div for CSS custom properties
- `src/index.css` — CSS variables rewritten to `var(--odon-*, fallback)` format, new `.odontogram-root` and `.dark .odontogram-root` selectors
- `src/theme.ts` — new file: `OdontogramThemeConfig` type and `applyThemeConfig()` function
- `src/odontogram.ts` — JSDoc comments for public API functions (`initOdontogram`, `destroyOdontogram`, `setNumberingSystem`, `clearSelection`, `setWisdomVisible`, `setShowBase`, `setOcclusalVisible`, `setHealthyPulpVisible`)
- `src/i18n/translations.ts` — JSDoc comments for `Language` type and `translations` object
- `src/i18n/useI18n.ts` — JSDoc comments: `t()`, `getI18nLanguage()`, `setI18nLanguage()`, `onI18nChange()`, `useI18n()`
- `src/utils/numbering.ts` — JSDoc comments: `NumberingSystem` type, `toLabel()` function with examples
- `src/status_extras.ts` — JSDoc comment for `STATUS_EXTRAS` object
- `vitest.config.ts` — new file: Vitest configuration with jsdom environment
- `package.json` — version 1.2.0 → 1.3.0, new dev dependencies (vitest, @testing-library/react, @testing-library/jest-dom, jsdom, typedoc)

## [1.2.0] - 2026-03-06

Dark mode support with standalone and controlled integration modes.

### Added
- **Dark mode** — full light/dark theme switching with comprehensive CSS overrides for all UI elements
  - New toggle button in the topbar (sun/moon icon) placed between the language selector and numbering system selector
  - **Standalone mode**: omit `darkMode` prop — the component manages its own theme state, toggling the `.dark` class on `<html>`
  - **Controlled mode**: pass `darkMode` and `onDarkModeChange` props to let the parent application control the theme
- New component props: `darkMode?: boolean`, `onDarkModeChange?: (dark: boolean) => void`
- Dark mode i18n labels (`theme.light` / `theme.dark`) for all 8 supported languages (HU/EN/DE/ES/IT/SK/PL/RU)
- 40+ dark theme CSS overrides: topbar, chart header, panel, cards, buttons, inputs, selects, tooltips, scrollbars, tooth labels, selection filters, status presets, and all interactive elements
- `.btn-theme` CSS class for the dark mode toggle button styling

### Changed
- `src/App.tsx` — added dark mode state management (internal + controlled), toggle button rendering with sun/moon SVG icons, `.dark` class lifecycle management
- `src/index.css` — added `.dark` block with comprehensive CSS overrides for all color-sensitive selectors
- `src/i18n/translations.ts` — added `theme.light` and `theme.dark` translation keys for all 8 languages
- README.md updated with dark mode integration instructions, component props table, and topbar description in all 4 documentation languages (EN/DE/ES/HU)

## [1.1.0] - 2026-03-03

Multi-language expansion and README overhaul.

### Added
- 5 new UI languages: Spanish (ES), Italian (IT), Slovak (SK), Polish (PL), Russian (RU) — total: 8 languages
- Flag emojis (🇭🇺🇬🇧🇩🇪🇪🇸🇮🇹🇸🇰🇵🇱🇷🇺) in language switcher for each language
- 162 translation keys per language (previously 157, extended with `language.es/it/sk/pl/ru`)
- README sections in 4 languages: English, German, Spanish, Hungarian
- Download, version, license, React, and TypeScript badges in README
- Emoji-enhanced section headers throughout README
- CHANGELOG.md version tracking

### Fixed
- Dropdown localization bug: crown, bridge unit, endo, filling, and mobility select elements now properly update their labels when switching languages (previously only `toothSelect` and `statusExtraSelect` were refreshed)

### Changed
- `Language` type extended from `"hu" | "en" | "de"` to `"hu" | "en" | "de" | "es" | "it" | "sk" | "pl" | "ru"`
- `LANGUAGE_OPTIONS` in App.tsx extended from 3 to 8 entries
- README.md fully rewritten (was EN+HU, now EN/DE/ES/HU with badges and emojis)
- I18n references updated from "HU/EN/DE" to "HU/EN/DE/ES/IT/SK/PL/RU" across all documentation

## [1.0.0] - 2026-02-21

First stable release of the React Advanced Odontogram — an interactive, SVG-based dental chart editor.

### Added

#### Core
- Interactive SVG-based odontogram with per-tooth visualization
- Multi-tooth annotation and selection system
- Topbar toggle controls for layer visibility
- Exposed selection controls API (start unselected by default)

#### Visual Layers
- Crown replace, crown needed, missing closed
- Radix, endo-filling-incomplete, parapulpal pin
- SVG assets moved to src with asset-import based build

#### Integration
- Submodule-ready architecture for embedding in parent projects
- Vite + React + TypeScript build pipeline
- Stable TypeScript build config with resolved type errors

#### Documentation
- English README with usage instructions
- ISO dental notation reference PDFs
- GitHub Pages support

### Fixed
- Odontogram init lifecycle and import handling
- Topbar toggle buttons duplicate click bindings

[1.11.1]: https://github.com/ZoliQua/React-Advanced-Odontogram/compare/v1.11.0...v1.11.1
[1.11.0]: https://github.com/ZoliQua/React-Advanced-Odontogram/compare/v1.10.0...v1.11.0
[1.10.0]: https://github.com/ZoliQua/React-Advanced-Odontogram/compare/v1.9.0...v1.10.0
[1.9.0]: https://github.com/ZoliQua/React-Advanced-Odontogram/compare/v1.8.0...v1.9.0
[1.8.0]: https://github.com/ZoliQua/React-Advanced-Odontogram/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/ZoliQua/React-Advanced-Odontogram/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/ZoliQua/React-Advanced-Odontogram/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/ZoliQua/React-Advanced-Odontogram/compare/v1.4.2...v1.5.0
[1.4.2]: https://github.com/ZoliQua/React-Advanced-Odontogram/compare/v1.4.1...v1.4.2
[1.4.1]: https://github.com/ZoliQua/React-Advanced-Odontogram/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/ZoliQua/React-Advanced-Odontogram/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/ZoliQua/React-Advanced-Odontogram/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/ZoliQua/React-Advanced-Odontogram/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/ZoliQua/React-Advanced-Odontogram/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/ZoliQua/React-Advanced-Odontogram/releases/tag/v1.0.0
