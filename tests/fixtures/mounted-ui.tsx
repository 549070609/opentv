import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { ReactFlowProvider } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import '@/styles/tokens.css';
import '@/styles/global.css';
import '@/components/canvas/workspace-panels.css';
import { Stage3DNode } from '@/components/canvas/nodes/Stage3DEntry';
import { ProjectTabBar } from '@/components/chrome/ProjectTabBar';
import { SelectDropdown } from '@/components/common/SelectDropdown';
import { RouteLoadingFallback } from '@/components/common/RouteBoundary';
import { PortalContainer } from '@/productRoot';
import * as store from '@/store/useAppStore';

const mount = document.querySelector('[data-od-product]')!;
const viewport = mount.querySelector<HTMLElement>('#viewport')!;
const portals = mount.querySelector<HTMLElement>('[data-opentv-portals]')!;
const root = createRoot(viewport);
const session = 'initializeStore' in store
  ? store.initializeStore({ get: () => null, set: () => {} })
  : undefined;
const render = (stage: boolean) => root.render(
  <MemoryRouter>
    <PortalContainer value={portals}>
      <div className="otv-app">
        <ProjectTabBar />
        <SelectDropdown testId="select" value="test" options={[{ value: 'test', label: 'Test' }]}
          onValueChange={() => {}} />
        <RouteLoadingFallback />
        {stage && (
          <ReactFlowProvider>
            <Stage3DNode id="stage" data={{ label: 'Stage', status: 'idle' }} />
          </ReactFlowProvider>
        )}
      </div>
    </PortalContainer>
  </MemoryRouter>,
);
render(false);
Object.assign(window, {
  showStage: () => render(true),
  dispose: () => { root.unmount(); session?.dispose(); },
});
