import {Config} from '@remotion/cli/config';

// Config própria do experimento: PNG com transparência, sem os ajustes de vídeo do template.
Config.setVideoImageFormat('png');
Config.setConcurrency(3);
Config.setCodec('h264');
Config.setPixelFormat('yuv420p');
Config.setCrf(18);
