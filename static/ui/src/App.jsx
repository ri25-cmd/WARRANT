import React from 'react';
import IssuePanel from './IssuePanel.jsx';
import ProjectPage from './ProjectPage.jsx';
import { Banner } from './shared.jsx';

export default function App({ ctx }) {
  if (!ctx) return <Banner>WARRANT could not read its Jira context. Reload the page.</Banner>;
  if (ctx.extension?.issue?.key) return <IssuePanel ctx={ctx} />;
  if (ctx.extension?.project?.key) return <ProjectPage ctx={ctx} />;
  return <Banner kind="info">Open WARRANT from a Jira issue or project.</Banner>;
}
