"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowBack } from "@mui/icons-material";
import { Button, Paper, Stack, Typography } from "@mui/material";
import { CrmMarketingFrame, useCrmSession } from "./shared";
import { campaignUrl } from "./campaign-common";
import CampaignEditor from "./campaign-editor";
import CampaignBrowser from "./campaign-browser";
import { workspaceSx } from "./workspace-styles";

export default function CrmCampaignsPage({ create = false }: { create?: boolean }) {
  return (
    <CrmMarketingFrame title="Campanhas">
      {create ? <NewCampaign /> : <CampaignBrowser />}
    </CrmMarketingFrame>
  );
}
function NewCampaign() {
  const { instance } = useCrmSession();
  const router = useRouter();
  const base = `/${instance}/crm-campaigns`;
  const params = useSearchParams();
  const rawReturn = params.get("returnTo");
  const initialUnit = params.get("unit");
  const units = `/${instance}/crm-units`;
  const fromUnits = rawReturn === units || !!rawReturn?.startsWith(`${units}?`);
  const returnTo = rawReturn && (fromUnits || rawReturn.startsWith(`${base}?`)) ? rawReturn : base;
  return (
    <Stack gap={2} sx={{ ...workspaceSx, maxWidth: 900 }}>
      <Button
        component={Link}
        href={returnTo}
        startIcon={<ArrowBack />}
        sx={{ alignSelf: "flex-start" }}
      >
        {fromUnits ? "Por unidade" : "Todas as campanhas"}
      </Button>
      <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
        <Typography variant="h5" component="h2" mb={2}>
          Nova campanha
        </Typography>
        <CampaignEditor
          initialUnit={initialUnit && /^\d+$/.test(initialUnit) ? initialUnit : undefined}
          onCancel={() => router.push(returnTo)}
          onSaved={(campaign) =>
            router.replace(campaignUrl(instance, campaign.CODIGO, returnTo, "audience"))
          }
        />
      </Paper>
    </Stack>
  );
}
