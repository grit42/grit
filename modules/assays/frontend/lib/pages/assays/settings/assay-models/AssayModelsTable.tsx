/**
 * Copyright 2025 grit42 A/S. <https://grit42.com/>
 *
 * This file is part of @grit42/assays.
 *
 * @grit42/assays is free software: you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation, either version 3 of the License, or  any later version.
 *
 * @grit42/assays is distributed in the hope that it will be useful, but
 * WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY
 * or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for
 * more details.
 *
 * You should have received a copy of the GNU General Public License along with
 * @grit42/assays. If not, see <https://www.gnu.org/licenses/>.
 */

import { Table, useSetupTableState } from "@grit42/table";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useToolbar } from "@grit42/core";
import Circle1NewIcon from "@grit42/client-library/icons/Circle1New";
import { useNavigate } from "react-router-dom";
import {
  Button,
  Dropdown,
  ErrorPage,
  Spinner,
} from "@grit42/client-library/components";
import { useTableColumns } from "@grit42/core/utils";
import {
  useAssayModelColumns,
  useInfiniteAssayModels,
} from "../../../../queries/assay_models";
import { CenteredColumnLayout } from "@grit42/client-library/layouts";
import ExportAssayModelsDialog from "./transfer/ExportAssayModelsDialog";

const DEFAULT_COLUMN_SIZES = {
  name: 200,
  description: 750,
} as const;

const AssayModelsTable = () => {
  const registerToolbarActions = useToolbar();
  const navigate = useNavigate();
  const { data: assayModelColumns } = useAssayModelColumns(undefined, {
    select: (data) =>
      data.map((d) => ({
        ...d,
        defaultColumnSize:
          DEFAULT_COLUMN_SIZES[d.name as keyof typeof DEFAULT_COLUMN_SIZES],
      })),
  });

  const tableColumns = useTableColumns(assayModelColumns);

  const navigateToNew = useCallback(() => navigate("new"), [navigate]);
  const navigateToImport = useCallback(() => navigate("import"), [navigate]);
  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false);

  useEffect(() => {
    return registerToolbarActions({
      actions: [
        {
          id: "NEW",
          icon: <Circle1NewIcon />,
          label: "New assay model",
          onClick: navigateToNew,
        },
      ],
      importItems: [
        {
          id: "IMPORT_ASSAY_MODELS",
          text: "Import assay models",
          onClick: navigateToImport,
        },
      ],
      import: { requiredPermissions: ["admin:assays"] },
      exportItems: [
        {
          id: "EXPORT_ASSAY_MODELS",
          text: "Export assay models...",
          onClick: () => setIsExportDialogOpen(true),
        },
      ],
    });
  }, [registerToolbarActions, navigateToNew, navigateToImport]);

  const tableState = useSetupTableState(
    "admin-assay_models-list",
    tableColumns,
  );

  const {
    data,
    isFetching,
    isFetchingNextPage,
    isError,
    error,
    fetchNextPage,
  } = useInfiniteAssayModels(tableState.sorting, tableState.filters);

  const flatData = useMemo(
    () => data?.pages.flatMap(({ data }) => data) ?? [],
    [data],
  );

  return (
    <CenteredColumnLayout>
      <Table
        header="Assay models"
        tableState={tableState}
        headerActions={
          <>
            <Dropdown
              menuItems={[
                { id: "IMPORT", text: "Import", onClick: navigateToImport },
                {
                  id: "EXPORT",
                  text: "Export...",
                  onClick: () => setIsExportDialogOpen(true),
                },
              ]}
            >
              <Button>Import / Export</Button>
            </Dropdown>
            <Button color="secondary" onClick={navigateToNew}>
              New
            </Button>
          </>
        }
        fitContent
        data={flatData}
        onRowClick={(row) => navigate(`${row.original.id}`)}
        loading={isFetching}
        noDataMessage={isError ? error : undefined}
        pagination={{
          fetchNextPage,
          isFetchingNextPage,
          totalRows: data?.pages[0]?.total,
        }}
      />
      {isExportDialogOpen && (
        <ExportAssayModelsDialog onClose={() => setIsExportDialogOpen(false)} />
      )}
    </CenteredColumnLayout>
  );
};

const AssayModelsTableWrapper = () => {
  const {
    isLoading: isAssayModelColumnsLoading,
    isError: isAssayModelColumnsError,
    error: assayModelColumnsError,
  } = useAssayModelColumns();

  if (isAssayModelColumnsLoading) return <Spinner />;
  if (isAssayModelColumnsError)
    return <ErrorPage error={assayModelColumnsError} />;
  return <AssayModelsTable />;
};

export default AssayModelsTableWrapper;
