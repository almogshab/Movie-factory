import { Composition, registerRoot } from 'remotion';
import { getDimensions } from '../../lib/schema/project';
import { createDefaultProjectConfig } from '../../lib/schema/defaults';
import { buildTimeline } from '../shared';
import { ProjectVideo, type VideoProps } from './composition';

registerRoot(() => (
  <Composition
    id='project'
    component={ProjectVideo}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={1}
    defaultProps={{ config: createDefaultProjectConfig(), assets: { media: {} } } as VideoProps}
    calculateMetadata={({ props }) => ({
      ...getDimensions(props.config.aspectRatio),
      fps: props.config.fps,
      durationInFrames: buildTimeline(props.config).totalFrames,
    })}
  />
));
