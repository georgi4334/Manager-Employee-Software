# ADR 0043: Arranging the menu groups

Status: accepted (2026-12-22)

## Context

The side menu lists its entries under fixed group headings (ADR 0037): My workday, Work, People, Growth, Insights, with
Dashboard, Waiting for me and Assistant on top and Administration apart at the bottom. People use the groups unevenly: a
project lead lives in Work, HR in People and Growth. They want the groups they use most near the top.

## Decision

- **Web only, a personal display choice**, like the collapsed menu (ADR 0042). The order is kept in the browser
  (`localStorage` key `intime.navOrder`, a JSON array of group ids, read and written in `try/catch`). It is not personal
  data, never sent to the server, not exported or erased. It is per browser, not per account.
- **What moves**: only the headed groups `workday`, `work`, `people`, `growth`, `insights` (`MOVABLE_NAV_GROUPS` in
  `app/nav.ts`). The unheaded top block stays first and Administration stays apart at the bottom. Entries inside a group
  keep their order.
- **Reading the stored value** (`normalizeGroupOrder`, pure): anything that is not an array of known ids is ignored;
  unknown and repeated ids are dropped and missing groups are appended in the default order, so a group added later
  simply appears and an old value never hides a group.
- **Moving** (`moveNavGroup`, pure): up or down swaps the group with the nearest **visible** neighbour (groups the user
  cannot see keep their places), and moving past either end changes nothing. The stored value is removed again when the
  order equals the default.
- **Where**: an outlined "Arrange menu" ⇅ button beside the first movable group heading of the expanded desktop menu (not on the icon rail:
  collapsing ends arranging). While arranging, each movable group heading gets "Move <group> up" / "Move <group> down"
  icon buttons (44px), and a bar above the groups has "Reset to default" (disabled while the order is the default)
  and "Done". The links keep working. Phones have no editor but the "More" sheet follows the same order.
- **Accessibility**: the arrange button has `aria-expanded`. A move button at the end stays focusable with
  `aria-disabled` (a disabled button would drop the keyboard focus after the move that took the group there). A polite
  live region says "<group> is now in position N of M". Nothing is animated (the list just reorders).
- **State**: a Zustand store (`shared/stores/nav-order.store.ts`); tests reset it with the other stores
  (`tests/setup.ts`).

## Consequences

- `groupNavItems(items, order)` takes the order; the Sidebar and the "More" sheet read it from the store.
- Moving entries between groups, hiding groups, a per-workspace default, an editor on phones and syncing the order across
  devices are out of scope.
