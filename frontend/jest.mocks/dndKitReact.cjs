// Test stand-in for "@dnd-kit/react". Jest cannot load dnd-kit (a dependency ships only as ES
// modules), and jsdom has no layout for dragging anyway. Drag and drop is checked in a real browser.
module.exports = {
  DragDropProvider: ({ children }) => children,
};
