// Which part of the page is selected. Pure, so that the page and the tests share it.
export type Target = { readonly figure: string; readonly part: number };

/** Pressing the selected part again, or anything but a part (`undefined`), clears the selection. */
export const press = (current: Target | undefined, pressed: Target | undefined): Target | undefined =>
  pressed === undefined || (current?.figure === pressed.figure && current.part === pressed.part) ? undefined : pressed;
