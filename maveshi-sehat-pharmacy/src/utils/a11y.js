/** Lets a focused element with role="button" be activated by Enter or Space, like a real button. */
export const clickOnEnter = (e) => {
  if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault();
  e.currentTarget.click();
};
