import { defineRelations } from "drizzle-orm"

import { agentsTable, agentVersionsTable } from "@workspace/db/schema/agents"
import { analyticsDashboardsTable } from "@workspace/db/schema/analytics"
import {
  account,
  invitation,
  member,
  organization,
  session,
  twoFactor,
  user,
} from "@workspace/db/schema/auth"
import {
  batchCallRecipientsTable,
  batchCallsTable,
} from "@workspace/db/schema/batch-calls"
import {
  callExtractionAgentsTable,
  callExtractionResultsTable,
  callExtractionsTable,
} from "@workspace/db/schema/call-extractions"
import { callsTable } from "@workspace/db/schema/calls"
import { contactsTable } from "@workspace/db/schema/contacts"
import {
  copilotConversationsTable,
  copilotMessagesTable,
} from "@workspace/db/schema/copilot"
import { creditPurchasesTable } from "@workspace/db/schema/credits"
import { knowledgeBaseDocumentsTable } from "@workspace/db/schema/knowledge-base"
import { phoneNumbersTable } from "@workspace/db/schema/phone-numbers"
import { webhookEndpointsTable } from "@workspace/db/schema/webhooks"

export const relations = defineRelations(
  {
    agentsTable,
    agentVersionsTable,
    analyticsDashboardsTable,
    batchCallsTable,
    batchCallRecipientsTable,
    callExtractionsTable,
    callExtractionAgentsTable,
    callExtractionResultsTable,
    callsTable,
    contactsTable,
    copilotConversationsTable,
    copilotMessagesTable,
    knowledgeBaseDocumentsTable,
    creditPurchasesTable,
    phoneNumbersTable,
    webhookEndpointsTable,
    user,
    session,
    account,
    twoFactor,
    organization,
    member,
    invitation,
  },
  (r) => ({
    agentsTable: {
      organization: r.one.organization({
        from: r.agentsTable.organizationId,
        to: r.organization.id,
      }),
      versions: r.many.agentVersionsTable({
        from: r.agentsTable.id,
        to: r.agentVersionsTable.agentId,
      }),
      phoneNumbers: r.many.phoneNumbersTable({
        from: r.agentsTable.id,
        to: r.phoneNumbersTable.agentId,
      }),
      calls: r.many.callsTable({
        from: r.agentsTable.id,
        to: r.callsTable.agentId,
      }),
      callExtractions: r.many.callExtractionAgentsTable({
        from: r.agentsTable.id,
        to: r.callExtractionAgentsTable.agentId,
      }),
      batchCalls: r.many.batchCallsTable({
        from: r.agentsTable.id,
        to: r.batchCallsTable.agentId,
      }),
    },
    agentVersionsTable: {
      agent: r.one.agentsTable({
        from: r.agentVersionsTable.agentId,
        to: r.agentsTable.id,
      }),
      phoneNumbers: r.many.phoneNumbersTable({
        from: r.agentVersionsTable.id,
        to: r.phoneNumbersTable.agentVersionId,
      }),
      calls: r.many.callsTable({
        from: r.agentVersionsTable.id,
        to: r.callsTable.agentVersionId,
      }),
      batchCalls: r.many.batchCallsTable({
        from: r.agentVersionsTable.id,
        to: r.batchCallsTable.agentVersionId,
      }),
    },
    batchCallsTable: {
      organization: r.one.organization({
        from: r.batchCallsTable.organizationId,
        to: r.organization.id,
      }),
      phoneNumber: r.one.phoneNumbersTable({
        from: r.batchCallsTable.phoneNumberId,
        to: r.phoneNumbersTable.id,
      }),
      agent: r.one.agentsTable({
        from: r.batchCallsTable.agentId,
        to: r.agentsTable.id,
      }),
      agentVersion: r.one.agentVersionsTable({
        from: r.batchCallsTable.agentVersionId,
        to: r.agentVersionsTable.id,
      }),
      recipients: r.many.batchCallRecipientsTable({
        from: r.batchCallsTable.id,
        to: r.batchCallRecipientsTable.batchCallId,
      }),
    },
    batchCallRecipientsTable: {
      batchCall: r.one.batchCallsTable({
        from: r.batchCallRecipientsTable.batchCallId,
        to: r.batchCallsTable.id,
      }),
    },
    callExtractionsTable: {
      organization: r.one.organization({
        from: r.callExtractionsTable.organizationId,
        to: r.organization.id,
      }),
      agents: r.many.callExtractionAgentsTable({
        from: r.callExtractionsTable.id,
        to: r.callExtractionAgentsTable.callExtractionId,
      }),
    },
    callExtractionAgentsTable: {
      callExtraction: r.one.callExtractionsTable({
        from: r.callExtractionAgentsTable.callExtractionId,
        to: r.callExtractionsTable.id,
      }),
      agent: r.one.agentsTable({
        from: r.callExtractionAgentsTable.agentId,
        to: r.agentsTable.id,
      }),
    },
    callExtractionResultsTable: {
      callExtraction: r.one.callExtractionsTable({
        from: r.callExtractionResultsTable.callExtractionId,
        to: r.callExtractionsTable.id,
      }),
    },
    callsTable: {
      extractionResults: r.many.callExtractionResultsTable({
        from: r.callsTable.id,
        to: r.callExtractionResultsTable.callId,
      }),
      organization: r.one.organization({
        from: r.callsTable.organizationId,
        to: r.organization.id,
      }),
      agent: r.one.agentsTable({
        from: r.callsTable.agentId,
        to: r.agentsTable.id,
      }),
      agentVersion: r.one.agentVersionsTable({
        from: r.callsTable.agentVersionId,
        to: r.agentVersionsTable.id,
      }),
      batchCall: r.one.batchCallsTable({
        from: r.callsTable.batchCallId,
        to: r.batchCallsTable.id,
      }),
      contact: r.one.contactsTable({
        from: r.callsTable.contactId,
        to: r.contactsTable.id,
      }),
    },
    knowledgeBaseDocumentsTable: {
      organization: r.one.organization({
        from: r.knowledgeBaseDocumentsTable.organizationId,
        to: r.organization.id,
      }),
    },
    contactsTable: {
      organization: r.one.organization({
        from: r.contactsTable.organizationId,
        to: r.organization.id,
      }),
      calls: r.many.callsTable({
        from: r.contactsTable.id,
        to: r.callsTable.contactId,
      }),
    },
    copilotConversationsTable: {
      organization: r.one.organization({
        from: r.copilotConversationsTable.organizationId,
        to: r.organization.id,
      }),
      user: r.one.user({
        from: r.copilotConversationsTable.userId,
        to: r.user.id,
      }),
      messages: r.many.copilotMessagesTable({
        from: r.copilotConversationsTable.id,
        to: r.copilotMessagesTable.conversationId,
      }),
    },
    copilotMessagesTable: {
      conversation: r.one.copilotConversationsTable({
        from: r.copilotMessagesTable.conversationId,
        to: r.copilotConversationsTable.id,
      }),
    },
    phoneNumbersTable: {
      organization: r.one.organization({
        from: r.phoneNumbersTable.organizationId,
        to: r.organization.id,
      }),
      agent: r.one.agentsTable({
        from: r.phoneNumbersTable.agentId,
        to: r.agentsTable.id,
      }),
      agentVersion: r.one.agentVersionsTable({
        from: r.phoneNumbersTable.agentVersionId,
        to: r.agentVersionsTable.id,
      }),
      batchCalls: r.many.batchCallsTable({
        from: r.phoneNumbersTable.id,
        to: r.batchCallsTable.phoneNumberId,
      }),
    },
    user: {
      sessions: r.many.session({
        from: r.user.id,
        to: r.session.userId,
      }),
      accounts: r.many.account({
        from: r.user.id,
        to: r.account.userId,
      }),
      twoFactors: r.many.twoFactor({
        from: r.user.id,
        to: r.twoFactor.userId,
      }),
      members: r.many.member({
        from: r.user.id,
        to: r.member.userId,
      }),
      copilotConversations: r.many.copilotConversationsTable({
        from: r.user.id,
        to: r.copilotConversationsTable.userId,
      }),
    },
    session: {
      user: r.one.user({
        from: r.session.userId,
        to: r.user.id,
      }),
    },
    account: {
      user: r.one.user({
        from: r.account.userId,
        to: r.user.id,
      }),
    },
    twoFactor: {
      user: r.one.user({
        from: r.twoFactor.userId,
        to: r.user.id,
      }),
    },
    organization: {
      members: r.many.member({
        from: r.organization.id,
        to: r.member.organizationId,
      }),
      invitations: r.many.invitation({
        from: r.organization.id,
        to: r.invitation.organizationId,
      }),
      agents: r.many.agentsTable({
        from: r.organization.id,
        to: r.agentsTable.organizationId,
      }),
      phoneNumbers: r.many.phoneNumbersTable({
        from: r.organization.id,
        to: r.phoneNumbersTable.organizationId,
      }),
      calls: r.many.callsTable({
        from: r.organization.id,
        to: r.callsTable.organizationId,
      }),
      contacts: r.many.contactsTable({
        from: r.organization.id,
        to: r.contactsTable.organizationId,
      }),
      knowledgeBaseDocuments: r.many.knowledgeBaseDocumentsTable({
        from: r.organization.id,
        to: r.knowledgeBaseDocumentsTable.organizationId,
      }),
      callExtractions: r.many.callExtractionsTable({
        from: r.organization.id,
        to: r.callExtractionsTable.organizationId,
      }),
      batchCalls: r.many.batchCallsTable({
        from: r.organization.id,
        to: r.batchCallsTable.organizationId,
      }),
      creditPurchases: r.many.creditPurchasesTable({
        from: r.organization.id,
        to: r.creditPurchasesTable.organizationId,
      }),
      copilotConversations: r.many.copilotConversationsTable({
        from: r.organization.id,
        to: r.copilotConversationsTable.organizationId,
      }),
    },
    creditPurchasesTable: {
      organization: r.one.organization({
        from: r.creditPurchasesTable.organizationId,
        to: r.organization.id,
      }),
    },
    member: {
      organization: r.one.organization({
        from: r.member.organizationId,
        to: r.organization.id,
      }),
      user: r.one.user({
        from: r.member.userId,
        to: r.user.id,
      }),
    },
    invitation: {
      organization: r.one.organization({
        from: r.invitation.organizationId,
        to: r.organization.id,
      }),
      inviter: r.one.user({
        from: r.invitation.inviterId,
        to: r.user.id,
      }),
    },
  })
)
