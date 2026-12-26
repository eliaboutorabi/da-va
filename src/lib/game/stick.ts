import type { Input } from './input';

export const directions = ['left', 'right', 'up', 'down'] as const;
type Direction = (typeof directions)[number];

// Equal 45° sectors, with a little hysteresis between a straight and a
// diagonal. Moving the thumb across a seam should not keep retriggering jump.
export function sector(x: number, y: number, prior: readonly Direction[] = []): Direction[] {
	const radius = Math.hypot(x, y);
	if (radius < (prior.length ? 0.17 : 0.24)) return [];
	const horizontal = x < 0 ? 'left' : 'right';
	const vertical = y < 0 ? 'up' : 'down';
	const result: Direction[] = [];
	const threshold = (key: Direction) => radius * (prior.includes(key) ? 0.33 : 0.4);
	if (Math.abs(x) > threshold(horizontal)) result.push(horizontal);
	if (Math.abs(y) > threshold(vertical)) result.push(vertical);
	return result;
}

export function directionPad(input: Input) {
	return (element: HTMLElement) => {
		const indicators = element.querySelectorAll('button');
		const active = new Map<number, Direction[]>();
		function steer(event: PointerEvent) {
			const id = event.pointerId;
			if (!active.has(id)) return;
			const { x, y, width, height } = element.getBoundingClientRect();
			const dx = ((event.clientX - x) * 2) / width - 1;
			const dy = ((event.clientY - y) * 2) / height - 1;
			const keys = sector(dx, dy, active.get(id));
			active.set(id, keys);
			input.steer(id, keys);
			const radius = Math.max(1, Math.hypot(dx, dy));
			element.style.setProperty('--dx', String(dx / radius));
			element.style.setProperty('--dy', String(dy / radius));
			light();
		}
		function light() {
			for (const [i, key] of directions.entries()) {
				indicators[i].classList.toggle(
					'held',
					[...active.values()].some((keys) => keys.includes(key))
				);
			}
		}
		function start(event: PointerEvent) {
			if (event.button !== 0) return;
			element.setPointerCapture(event.pointerId);
			active.set(event.pointerId, []);
			steer(event);
		}
		function release(event: PointerEvent) {
			if (!active.delete(event.pointerId)) return;
			input.steer(event.pointerId, [], event.type === 'pointerup');
			if (!active.size) {
				element.style.removeProperty('--dx');
				element.style.removeProperty('--dy');
			}
			light();
		}
		const listeners = new AbortController();
		const { signal } = listeners;
		element.addEventListener('pointerdown', start, { signal });
		element.addEventListener('pointermove', steer, { signal });
		element.addEventListener('pointerup', release, { signal });
		element.addEventListener('pointercancel', release, { signal });
		element.addEventListener('lostpointercapture', release, { signal });
		return () => {
			listeners.abort();
			for (const id of active.keys()) input.steer(id, []);
		};
	};
}
