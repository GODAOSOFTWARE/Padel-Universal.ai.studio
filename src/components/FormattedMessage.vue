<script setup lang="ts">
import { computed } from "vue";
import { markdownClasses } from "../styles/uiClasses";

interface InlineToken {
  type: "text" | "bold" | "code";
  value: string;
}

type Block =
  | { type: "heading"; tokens: InlineToken[] }
  | { type: "paragraph"; tokens: InlineToken[] }
  | { type: "ul"; items: InlineToken[][] }
  | { type: "ol"; items: InlineToken[][] };

const props = withDefaults(
  defineProps<{
    text: string;
    isUser?: boolean;
  }>(),
  {
    isUser: false,
  },
);

function parseInline(line: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: "text", value: line.slice(lastIndex, match.index) });
    }
    const raw = match[0];
    if (raw.startsWith("**") && raw.endsWith("**")) {
      tokens.push({ type: "bold", value: raw.slice(2, -2) });
    } else if (raw.startsWith("`") && raw.endsWith("`")) {
      tokens.push({ type: "code", value: raw.slice(1, -1) });
    }
    lastIndex = match.index + raw.length;
  }

  if (lastIndex < line.length) {
    tokens.push({ type: "text", value: line.slice(lastIndex) });
  }
  return tokens;
}

const blocks = computed<Block[]>(() => {
  const lines = props.text.split("\n");
  const result: Block[] = [];
  let listBuffer: { ordered: boolean; items: InlineToken[][] } | null = null;

  const flushList = () => {
    if (!listBuffer) return;
    result.push({
      type: listBuffer.ordered ? "ol" : "ul",
      items: listBuffer.items,
    });
    listBuffer = null;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList();
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushList();
      result.push({ type: "heading", tokens: parseInline(headingMatch[2]) });
      continue;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      if (listBuffer && listBuffer.ordered) flushList();
      if (!listBuffer) listBuffer = { ordered: false, items: [] };
      listBuffer.items.push(parseInline(bulletMatch[1]));
      continue;
    }

    const orderedMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (orderedMatch) {
      if (listBuffer && !listBuffer.ordered) flushList();
      if (!listBuffer) listBuffer = { ordered: true, items: [] };
      listBuffer.items.push(parseInline(orderedMatch[1]));
      continue;
    }

    flushList();
    result.push({ type: "paragraph", tokens: parseInline(trimmed) });
  }

  flushList();
  return result;
});
</script>

<template>
  <div :class="markdownClasses.container">
    <template v-for="(block, bIdx) in blocks" :key="bIdx">
      <p
        v-if="block.type === 'heading'"
        :class="
          isUser ? markdownClasses.headingUser : markdownClasses.headingAssistant
        "
      >
        <template v-for="(tok, tIdx) in block.tokens" :key="tIdx">
          <strong
            v-if="tok.type === 'bold'"
            :class="
              isUser ? markdownClasses.boldUser : markdownClasses.boldAssistant
            "
          >
            {{ tok.value }}
          </strong>
          <code
            v-else-if="tok.type === 'code'"
            :class="
              isUser ? markdownClasses.codeUser : markdownClasses.codeAssistant
            "
          >
            {{ tok.value }}
          </code>
          <template v-else>{{ tok.value }}</template>
        </template>
      </p>

      <ul
        v-else-if="block.type === 'ul'"
        :class="markdownClasses.unorderedList"
      >
        <li
          v-for="(item, iIdx) in block.items"
          :key="iIdx"
          :class="markdownClasses.listItem"
        >
          <template v-for="(tok, tIdx) in item" :key="tIdx">
            <strong
              v-if="tok.type === 'bold'"
              :class="
                isUser ? markdownClasses.boldUser : markdownClasses.boldAssistant
              "
            >
              {{ tok.value }}
            </strong>
            <code
              v-else-if="tok.type === 'code'"
              :class="
                isUser ? markdownClasses.codeUser : markdownClasses.codeAssistant
              "
            >
              {{ tok.value }}
            </code>
            <template v-else>{{ tok.value }}</template>
          </template>
        </li>
      </ul>

      <ol
        v-else-if="block.type === 'ol'"
        :class="markdownClasses.orderedList"
      >
        <li
          v-for="(item, iIdx) in block.items"
          :key="iIdx"
          :class="markdownClasses.listItem"
        >
          <template v-for="(tok, tIdx) in item" :key="tIdx">
            <strong
              v-if="tok.type === 'bold'"
              :class="
                isUser ? markdownClasses.boldUser : markdownClasses.boldAssistant
              "
            >
              {{ tok.value }}
            </strong>
            <code
              v-else-if="tok.type === 'code'"
              :class="
                isUser ? markdownClasses.codeUser : markdownClasses.codeAssistant
              "
            >
              {{ tok.value }}
            </code>
            <template v-else>{{ tok.value }}</template>
          </template>
        </li>
      </ol>

      <p v-else :class="markdownClasses.paragraph">
        <template v-for="(tok, tIdx) in block.tokens" :key="tIdx">
          <strong
            v-if="tok.type === 'bold'"
            :class="
              isUser ? markdownClasses.boldUser : markdownClasses.boldAssistant
            "
          >
            {{ tok.value }}
          </strong>
          <code
            v-else-if="tok.type === 'code'"
            :class="
              isUser ? markdownClasses.codeUser : markdownClasses.codeAssistant
            "
          >
            {{ tok.value }}
          </code>
          <template v-else>{{ tok.value }}</template>
        </template>
      </p>
    </template>
  </div>
</template>
