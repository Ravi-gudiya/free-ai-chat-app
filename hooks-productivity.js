(function (global) {
  "use strict";

  const React = global.React;
  const { useState, useEffect, useRef, useMemo, useCallback } = React;

  function useLazyModule(moduleKey, scriptSrc, checkReady) {
    const [ready, setReady] = useState(() => Boolean(checkReady()));
    const [error, setError] = useState(null);

    useEffect(() => {
      if (checkReady()) {
        setReady(true);
        return;
      }
      let cancelled = false;
      setError(null);
      global.ProductivityServices.loadExternalScript(scriptSrc)
        .then(() => {
          if (!cancelled) setReady(true);
        })
        .catch((err) => {
          if (!cancelled) setError(err?.message || `Failed to load ${moduleKey}`);
        });
      return () => {
        cancelled = true;
      };
    }, [moduleKey, scriptSrc]);

    return { ready, error };
  }

  function useToolHistory(storageKey) {
    const [items, setItems] = useState(() => {
      try {
        const parsed = JSON.parse(localStorage.getItem(storageKey) || "[]");
        return Array.isArray(parsed) ? parsed : [];
      } catch (_) {
        return [];
      }
    });
    const [search, setSearch] = useState("");

    useEffect(() => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(items));
      } catch (_) {
        // ignore quota errors
      }
    }, [storageKey, items]);

    const addItem = useCallback((entry) => {
      setItems((prev) => [{ id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, timestamp: Date.now(), ...entry }, ...prev].slice(0, 40));
    }, []);

    const clearHistory = useCallback(() => setItems([]), []);

    const filteredItems = useMemo(() => {
      const q = search.trim().toLowerCase();
      if (!q) return items;
      return items.filter((item) =>
        Object.values(item).some((val) => typeof val === "string" && val.toLowerCase().includes(q))
      );
    }, [items, search]);

    return { items, filteredItems, search, setSearch, addItem, clearHistory };
  }

  function useFileDrop({ multiple = false, onFiles }) {
    const [isDragging, setIsDragging] = useState(false);
    const inputRef = useRef(null);

    const handleFiles = useCallback(
      (fileList) => {
        const arr = Array.from(fileList || []);
        if (!arr.length) return;
        onFiles(multiple ? arr : arr[0]);
      },
      [multiple, onFiles]
    );

    const bindDropzone = {
      onDragOver: (e) => {
        e.preventDefault();
        setIsDragging(true);
      },
      onDragLeave: (e) => {
        e.preventDefault();
        setIsDragging(false);
      },
      onDrop: (e) => {
        e.preventDefault();
        setIsDragging(false);
        handleFiles(e.dataTransfer?.files);
      },
      onClick: () => inputRef.current?.click()
    };

    return { isDragging, inputRef, bindDropzone, handleFiles };
  }

  function useTaskRunner() {
    const [status, setStatus] = useState("idle"); // idle | running | success | error | canceled
    const [progress, setProgress] = useState(0);
    const [error, setError] = useState("");
    const abortRef = useRef(null);

    const run = useCallback(async (taskFn) => {
      const controller = new AbortController();
      abortRef.current = controller;
      setStatus("running");
      setProgress(5);
      setError("");
      try {
        const result = await taskFn({
          signal: controller.signal,
          onProgress: (p) => setProgress(Math.max(0, Math.min(100, p)))
        });
        setProgress(100);
        setStatus("success");
        return result;
      } catch (err) {
        if (err && err.name === "AbortError") {
          setStatus("canceled");
        } else {
          setStatus("error");
          setError(err?.message || "Operation failed.");
        }
        return null;
      } finally {
        abortRef.current = null;
      }
    }, []);

    const cancel = useCallback(() => {
      if (abortRef.current) abortRef.current.abort();
    }, []);

    const reset = useCallback(() => {
      setStatus("idle");
      setProgress(0);
      setError("");
    }, []);

    return { status, progress, error, run, cancel, reset };
  }

  global.ProductivityHooks = {
    useLazyModule,
    useToolHistory,
    useFileDrop,
    useTaskRunner
  };
})(window);
