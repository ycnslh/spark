// Remplace react-style-singleton : Radix (react-remove-scroll) injectait des
// <style> dynamiques, incompatibles avec `style-src 'self'`. Les styles de
// verrouillage de défilement sont fournis statiquement par theme.css.
export function styleSingleton() {
  return function Style() {
    return null;
  };
}

export function stylesheetSingleton() {
  return { add() {}, remove() {} };
}

export function styleHookSingleton() {
  return function useStyle() {};
}
