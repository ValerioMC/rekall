<script setup lang="ts">
import AppButton from '@/components/ui/AppButton.vue'
import FormPanel from '@/components/ui/FormPanel.vue'
</script>

<template>
  <FormPanel title="Connections" aria-label="Connections" data-testid="connections-section">
    <div class="flex flex-col gap-3 p-5">
      <p class="max-w-[60ch] text-body text-text-muted">
        GitLab, GitHub, Kubernetes, Jira, Confluence and Grafana accounts are shared with companies and bound to projects. They have a screen of their own, with their credentials and who uses them.
      </p>
      <div>
        <RouterLink to="/connections"><AppButton variant="secondary" size="sm">Open Connections</AppButton></RouterLink>
      </div>
    </div>
  </FormPanel>
</template>
