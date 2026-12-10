import { readAgentNodes, readMagnusInstallation } from '../../modules/software/magnus-api';
import type { SoftwareMagnus } from '../contract';

export const softwareMagnus: SoftwareMagnus = { installation: readMagnusInstallation, agents: readAgentNodes };
