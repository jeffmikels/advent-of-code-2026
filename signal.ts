let activeObserver: any = null;

export type voidfn = () => void;
export type typedfn<T> = () => T;
export type signal<T> = { value: T };
export type observer = { execute: voidfn; dependencies: Set<Set<observer>> };

export function signal<T>(initialValue: T | undefined): signal<T> {
  let value = initialValue;
  const subscribers = new Set<observer>();

  return {
    get value(): T | undefined {
      // Automatically subscribe the currently running effect or computed
      if (activeObserver) {
        subscribers.add(activeObserver);
        activeObserver.dependencies.add(subscribers);
      }
      return value;
    },
    set value(newValue: T | undefined) {
      if (Object.is(value, newValue)) return;
      value = newValue;
      // Clone to prevent infinite loops if an effect re-subscribes during execution
      for (const observer of [...subscribers]) {
        observer.execute();
      }
    },
  } as signal<T>;
}

export function effect(fn: voidfn) {
  const observer: observer = {
    dependencies: new Set<Set<observer>>(),
    execute() {
      cleanup(observer);
      const prevObserver = activeObserver;
      activeObserver = observer;
      try {
        fn();
      } finally {
        activeObserver = prevObserver;
      }
    },
  };

  observer.execute();

  // Return a dispose function to manually stop the effect
  return () => cleanup(observer);
}

export function computed<T>(fn: typedfn<T>) {
  const derived = signal<T>(undefined);
  effect(() => {
    derived.value = fn();
  });
  return {
    get value() {
      return derived.value;
    },
  };
}

function cleanup(observer: observer) {
  for (const depSet of observer.dependencies) {
    depSet.delete(observer);
  }
  observer.dependencies.clear();
}
