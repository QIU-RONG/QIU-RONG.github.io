import projectsData from './projects.json';

export interface Project {
  title: string;
  tagline: string;
  description: string;
  year: string;
  status: '已上线' | '开源' | '进行中';
  featured?: boolean;
  stack: string[];
  demoUrl?: string;
  repoUrl?: string;
}

export const PROJECTS: Project[] = projectsData as Project[];
