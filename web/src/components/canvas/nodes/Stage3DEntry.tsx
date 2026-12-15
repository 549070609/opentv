import { lazy, Suspense } from 'react';
import type { NodeProps } from '@xyflow/react';

const LazyStage = lazy(() => import('./Stage3DNode').then(module => ({ default: module.Stage3DNode })));

// Keep the canvas interactive while this node loads its renderer.
export function Stage3DNode(props: NodeProps) {
  return (
    <Suspense fallback={null}>
      <LazyStage {...props} />
    </Suspense>
  );
}
