import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Button, Heading, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';

// Issue panel. Shows the same audit the MCP tools return, where the
// outgoing owner is already looking: inside the issue.
const App = () => {
  const [state, setState] = useState({ loading: true });

  const load = async () => {
    setState({ loading: true });
    try {
      const result = await invoke('getHandover');
      setState({ loading: false, ...result });
    } catch (err) {
      setState({ loading: false, error: String(err?.message || err) });
    }
  };

  useEffect(() => {
    load();
  }, []);

  const post = async () => {
    setState((s) => ({ ...s, posting: true }));
    const result = await invoke('postHandover', {});
    setState((s) => ({ ...s, posting: false, message: result.message, error: result.error }));
  };

  if (state.loading) return <Text>Checking whether this issue can change hands...</Text>;
  if (state.error) return <Text>ShiftLedger could not read this issue: {state.error}</Text>;

  const { audit } = state;
  return (
    <Stack space="space.150">
      <Heading size="medium">
        Handover score {audit.score}/100 - {audit.grade}
      </Heading>
      <Text>
        Owner: {audit.assignee}. Status: {audit.status}. Priority: {audit.priority}.
      </Text>
      {audit.findings.length === 0 ? (
        <Text>No gaps found. This issue can change hands as it stands.</Text>
      ) : (
        audit.findings.map((f) => (
          <Text key={f.id}>
            [{f.severity}] {f.message} Fix: {f.fix}
          </Text>
        ))
      )}
      {state.message ? <Text>{state.message}</Text> : null}
      <Button appearance="primary" onClick={post} isDisabled={state.posting}>
        {state.posting ? 'Posting...' : 'Post handover packet as a comment'}
      </Button>
      <Button onClick={load}>Re-check</Button>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
