<script lang="ts">
import { defineComponent } from 'vue'
import { claimHeaderAnchor } from '@/composables/useHeaderAnchor'

/**
 * A screen's say in the header. The bar itself lives in `ConsoleHeaderHost` and stays put across
 * screens; this only hands it the anchors the screen is about, and renders nothing.
 */
export default defineComponent({
  props: { anchor: { type: String, default: undefined } },
  setup(props) {
    claimHeaderAnchor(() => props.anchor)
    return () => null
  }
})
</script>
