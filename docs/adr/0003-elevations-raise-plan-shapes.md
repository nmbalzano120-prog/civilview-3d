# Elevations raise plan shapes; projections are not checked for overlap

The generalization sheets have plan shapes that aren't constant-width strips: pedestals (ST-23 to ST-25) and a backwall with skewed ends under a crowned deck (ST-21). Their heights are drawn only in an elevation. So a plan outline with the same id in an elevation is raised between the bottom and top drawn there. It is cut at every station where the elevation's profile bends, so a sloped or crowned top is followed exactly. Its length along the elevation's line is cross-checked against the elevation.

An element drawn only in an elevation has no plan shape and so no depth. It is outlined on the elevation and flagged, not given a guessed thickness.

A plan or an elevation is a projection, so elements at different depths overlap as drawn: ST-21's pedestals stand in front of the backwall. The overlap check now runs only in sections, where an overlap really is a misread.

## Considered Options

- **Raise plan outlines only to a flat top, flagging any slope.** Rejected: ST-21's backwall would lose its crown, which is what the elevation is for.
- **Give elevation-only elements a nominal thickness.** Rejected: that invents depth the drawing doesn't show, which ADR 0001 rules out.
- **Keep checking overlap in elevations, with a way to mark elements as in front.** Rejected for now: it adds a field the extraction must get right, and only catches misreads a section check already catches.
