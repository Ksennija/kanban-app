// Test stand-in for "@dnd-kit/react/sortable": nothing is draggable and nothing is a sortable.
// See dndKitReact.cjs.
module.exports = {
  useSortable: () => ({
    ref: () => {},
    handleRef: () => {},
    isDragging: false,
  }),
  isSortable: () => false,
};
