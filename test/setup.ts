// jsdom has no layout engine; ProseMirror asks for rectangles when it scrolls to the cursor.
const rect = () => new DOMRectStub();

class DOMRectStub {
  top = 0;
  left = 0;
  right = 0;
  bottom = 0;
  width = 0;
  height = 0;
  x = 0;
  y = 0;
}

Range.prototype.getBoundingClientRect = rect as never;
Range.prototype.getClientRects = (() => [rect()]) as never;
