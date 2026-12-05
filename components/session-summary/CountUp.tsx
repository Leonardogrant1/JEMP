import { JempText } from '@/components/jemp-text';
import { useEffect, useState, type ComponentProps } from 'react';

/** Zahl, die beim Erscheinen von 0 auf ihren Wert hochzählt (ease-out). */
export function CountUp({ value, duration = 900, delay = 0, format = String, ...text }: {
    value: number;
    duration?: number;
    delay?: number;
    format?: (n: number) => string;
} & Omit<ComponentProps<typeof JempText>, 'children'>) {
    const [shown, setShown] = useState(0);

    useEffect(() => {
        let frame = 0;
        let start: number | null = null;
        const tick = (now: number) => {
            if (start === null) start = now + delay;
            const t = Math.min(1, Math.max(0, (now - start) / duration));
            setShown(value * (1 - Math.pow(1 - t, 3)));
            if (t < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [value, duration, delay]);

    return <JempText {...text}>{format(Math.round(shown))}</JempText>;
}
