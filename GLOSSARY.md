# CivilView 3D

Turns a civil or structural plan detail into a 3D model for people who already read plans. **Drawing-faithful** modeling shows what the drawing shows and nothing more.

## Modes

**Drawing-faithful mode**:
The default way a drawing becomes a model: Claude describes the geometry the crops show as a **Faithful model**, instead of choosing a **Subtype**.
_Avoid_: freeform mode, generic mode

**Subtype**:
A predefined, parameterized kind of element in a discipline (for example a cantilever abutment or an MPT lane closure), with presets and engineering checks.
_Avoid_: template, type (alone)

**Preset suggestion**:
A **Subtype** with filled-in parameters that Claude says the drawing also matches, offered to the user as an alternative and never applied on its own.
_Avoid_: fallback, nearest match

## The faithful model

**Faithful model**:
Everything read from one detail: its **Views**, **Callouts**, **Flags** and **References**.
_Avoid_: IR, extraction result, scene

**View**:
One crop's drawing with its own 2D frame and a view type: section, plan, elevation, or a text-only notes, bar list or legend view.
_Avoid_: crop (a crop is the image; the view is what was read from it), sheet

**Anchor**:
The one named reference line or elevation datum that ties a **View** to the model.
_Avoid_: origin, registration point

**Element**:
One region of the drawing, such as an approach slab, existing stem, keyway or stone gutter, with a name, material, **Phase** and closed outline. The same element in two **Views** keeps one id.
_Avoid_: part, solid, object

**Phase**:
The state an **Element** is shown in: existing to remain, existing to remove, new, or temporary.
_Avoid_: stage, status

**Confidence**:
How a dimension was obtained: labeled (written on the drawing), derived (calculated from labeled values) or scaled (measured off the image).
_Avoid_: accuracy, certainty

**Annotation**:
A construction line the drawing shows, such as a saw cut, construction joint, waterstop line or centerline.
_Avoid_: markup, line

**Dimension string**:
A chain of dimensions as the drawing writes it, whose segments should add up to its overall dimension.
_Avoid_: dimension chain, measurement

**Bar**:
A reinforcing or drill-and-grout bar drawn for presentation only, with its mark, decoded meaning, spacing and embedment.
_Avoid_: rebar element, reinforcement design

**Level**:
An elevation written on the drawing, such as EL. 203.28, shown as a tag at the point it labels.
_Avoid_: elevation (alone: an elevation is also a kind of **View**), height

**Construction stage**:
A step in the order of work, such as STAGE 2 or STAGE 3 reconstruction, drawn as a labeled limit line. It is not a **Phase**: work in every stage is still existing, removed, new or temporary.
_Avoid_: phase

**Bar mark**:
The bar list's code for a **Bar**, for example 4BAG03 (#4, Begin Abutment, Galvanized, sequence 03).
_Avoid_: bar ID, bar code

## Checking against the drawing

**Callout**:
A piece of text on a crop, quoted exactly, with whether it was modeled, labeled or flagged.
_Avoid_: label (a label is what the 3D view shows), note

**Flag**:
Something the drawing refers to that couldn't be read or isn't on the crops, shown in place and never guessed.
_Avoid_: unmapped, not modeled, warning

**Reference**:
A **Callout** pointing to information elsewhere, such as "SEE NOTE 6" or "SEE DWG ST-45", that the user can add as another crop.
_Avoid_: link, cross-reference

**Typical slice**:
The 2'-0" length a section is shown at when the drawing states no length, labeled as such.
_Avoid_: default length, sample length

**Shown apart**:
A **View** drawn beside the model, past its far side, at its own scale, instead of fitted into it: an enlarged detail (labeled "detail") or a view whose **Anchor** can't be resolved (flagged with why). Never dropped.
_Avoid_: hidden, not shown, left out

**Stated height**:
A plan **Element**'s height written on the drawing (2'-6" HIGH), used only when no section or elevation draws the element, and labeled as written.
_Avoid_: default height, assumed height

**Golden model**:
A **Faithful model** read by hand from a sheet, with dimensions and labels only, used by the tests as the right answer and as the canned reply in browser checks.
_Avoid_: fixture (alone), expected output

**Phase legend**:
The key to the **Phase** styles, on screen and in the exported PNG, listing only the phases shown at the current stage of the before/after toggle.
_Avoid_: material legend (that is the subtype mode's key)

## Testing against drawings

**Silent failure**:
A disagreement with a **Golden model** that no check, warning or checklist row reports. The test set's hard rule is none.
_Avoid_: miss (a reported miss is not silent)

**Rulebook**:
The one source of reading rules (`src/extraction/rules.ts`): a core for every sheet plus a chapter per drawing type, each rule with where it was learned and its test. The prompt is built from it.
_Avoid_: golden rule, prompt rules (alone)

**Unverified golden model**:
A **Golden model** drafted by an agent that the user hasn't yet checked against its sheet. It doesn't count toward the score.
_Avoid_: draft fixture
