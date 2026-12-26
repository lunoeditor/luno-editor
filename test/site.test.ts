import { describe, expect, it } from 'vitest';
import { commandGroups, commands, methodGroups, methods, toolbarItems } from '../demo/content/reference';
import { toolbarItems as items } from '../src/ui/items';

// The type check covers names that are missing from the records; this covers the lists shown on the page.
describe('API reference', () => {
  const sorted = (names: string[]) => [...names].sort();

  it('lists every toolbar item', () => {
    expect(sorted(toolbarItems.map(([name]) => name))).toEqual(sorted(Object.keys(items)));
  });

  it('shows every command and method once', () => {
    expect(sorted(commandGroups.flatMap(([, names]) => names))).toEqual(sorted(Object.keys(commands)));
    expect(sorted(methodGroups.flatMap(([, names]) => names))).toEqual(sorted(Object.keys(methods)));
  });
});
