import { Injectable, Logger } from '@nestjs/common';
import {
  ImportPreCheckErrorType,
  ImportPreCheckError,
  ImportPreCheckSheetResult,
  ImportPreCheckResult,
  ImportPreCheckOptions,
  FileImportSheet,
  FileImportType,
  FileImportParserConfig,
  AttachmentReqType,
  UITypes,
  validateRowFilters,
  FilterType,
  NcErrorType,
} from 'nocodb-sdk';
import type { NcContext, NcRequest } from '~/interface/config';
import { openImportAttachmentStream } from '~/modules/jobs/jobs/data-import/attachment-stream';
import { getImportHandler } from '~/modules/jobs/jobs/data-import/handlers';
import { getCheckboxValue } from '~/modules/jobs/jobs/data-import/csv-type-detector';
import { Column, Model, Source, View, Filter } from '~/models';
import { NcError } from '~/helpers/catchError';
import Papa from 'papaparse';

const MAX_ERROR_SAMPLES = 1000;

interface ColumnMapEntry {
  destCn: string;
  uidt: UITypes;
  column: Column;
}

interface FailedRowWithData {
  rowNumber: number;
  originalRow: Record<string, any>;
  mappedRow: Record<string, any>;
  errors: ImportPreCheckError[];
}

interface SheetPrecheckResultWithData {
  sheetResult: ImportPreCheckSheetResult;
  failedRows: FailedRowWithData[];
}

@Injectable()
export class DataImportPrecheckService {
  private readonly logger = new Logger(DataImportPrecheckService.name);

  async precheck(
    context: NcContext,
    params: {
      baseId: string;
      sourceId: string;
      importType?: FileImportType;
      attachment: Pick<AttachmentReqType, 'path' | 'url'>;
      sheets: FileImportSheet[];
      parserConfig: FileImportParserConfig;
      options?: ImportPreCheckOptions;
      req: NcRequest;
    },
  ): Promise<ImportPreCheckResult> {
    const {
      baseId,
      sourceId,
      attachment,
      sheets,
      options = {},
      req,
    } = params;
    const importType = params.importType || 'csv';

    const source = await Source.get(context, sourceId);
    if (!source) NcError.sourceNotFound(sourceId);

    const viewId = options.viewId;
    let viewFilter: FilterType[] = [];
    let view: View | null = null;

    if (viewId && options.checkFilterRules !== false) {
      view = await View.get(context, viewId);
      if (!view) NcError.viewNotFound(viewId);

      const filterModel = await Filter.getOrCreateViewFilter(
        context,
        viewId,
      );
      if (filterModel && filterModel.children) {
        viewFilter = filterModel.children as FilterType[];
      }
    }

    const sheetResults: ImportPreCheckSheetResult[] = [];

    for (const spec of sheets) {
      const sheetResult = await this.precheckSheet({
        context,
        baseId,
        sourceId,
        importType,
        attachment,
        spec,
        parserConfig: params.parserConfig,
        options,
        viewFilter,
        view,
        req,
      });
      sheetResults.push(sheetResult);
    }

    const allFailedCount = sheetResults.reduce(
      (sum, s) => sum + s.rowsFailed,
      0,
    );

    return {
      sheets: sheetResults,
      canProceed: allFailedCount === 0,
      viewId,
    };
  }

  private async precheckSheet(params: {
    context: NcContext;
    baseId: string;
    sourceId: string;
    importType: FileImportType;
    attachment: Pick<AttachmentReqType, 'path' | 'url'>;
    spec: FileImportSheet;
    parserConfig: FileImportParserConfig;
    options: ImportPreCheckOptions;
    viewFilter: FilterType[];
    view: View | null;
    req: NcRequest;
  }): Promise<ImportPreCheckSheetResult> {
    const {
      context,
      baseId,
      importType,
      attachment,
      spec,
      parserConfig,
      options,
      viewFilter,
      view,
      req,
    } = params;

    const errors: ImportPreCheckError[] = [];
    const errorSummary = {
      requiredFieldMissing: 0,
      fieldTypeMismatch: 0,
      uniqueConstraintViolation: 0,
      filterRuleViolation: 0,
      invalidValue: 0,
    };

    let totalRows = 0;
    let rowsToInsert = 0;
    let rowsToUpdate = 0;
    let rowsFailed = 0;

    const tableId = spec.tableId;
    if (!tableId) {
      errors.push({
        rowNumber: 0,
        errorType: ImportPreCheckErrorType.INVALID_VALUE,
        message: 'Table ID is required for pre-check when importing to existing table',
      });
      errorSummary.invalidValue++;
      return {
        sheetName: spec.sheetName,
        tableId: spec.tableId,
        tableName: spec.tableName,
        totalRows: 0,
        rowsToInsert: 0,
        rowsToUpdate: 0,
        rowsFailed: 0,
        errors,
        errorSummary,
      };
    }

    const model = await Model.get(context, tableId);
    if (!model) NcError.tableNotFound(tableId);
    await model.getColumns(context);

    const tableColumns = model.columns as Column[];
    const findDest = (name: string) =>
      tableColumns.find(
        (c) => c.column_name === name || c.title === name,
      );

    const colMap: Record<string, ColumnMapEntry> = {};
    if (spec.columnMapping) {
      for (const m of spec.columnMapping) {
        if (!m.enabled) continue;
        const src = (spec.columns ?? []).find(
          (c) => c.column_name === m.sourceCn || c.title === m.sourceCn,
        );
        const dest = findDest(m.destCn);
        if (src && dest) {
          colMap[src.column_name] = {
            destCn: dest.column_name,
            uidt: dest.uidt as UITypes,
            column: dest,
          };
        }
      }
    } else {
      for (const col of spec.columns ?? []) {
        const dest = findDest(col.column_name) ?? findDest(col.title);
        if (dest) {
          colMap[col.column_name] = {
            destCn: dest.column_name,
            uidt: dest.uidt as UITypes,
            column: dest,
          };
        }
      }
    }

    const uniqueColumns = tableColumns.filter(
      (c) => c.un === true || c.unique === true,
    );
    const requiredColumns = tableColumns.filter((c) => c.rqd === true);

    const uniqueValuesInCsv: Record<string, Set<any>> = {};
    for (const col of uniqueColumns) {
      uniqueValuesInCsv[col.column_name] = new Set();
    }

    const uniqueValuesInDb: Record<string, Set<any>> = {};
    if (options.checkUniqueConstraints !== false && uniqueColumns.length > 0) {
      for (const col of uniqueColumns) {
        const existingValues = await this.getExistingUniqueValues(
          context,
          model,
          col,
        );
        uniqueValuesInDb[col.column_name] = new Set(existingValues);
      }
    }

    const readStream = await openImportAttachmentStream(
      importType,
      attachment,
      parserConfig?.encoding,
    );
    const handler = getImportHandler(importType);

    const primaryKeyColumns = tableColumns.filter((c) => c.pk === true);
    const hasPrimaryKeyMapping = primaryKeyColumns.some((pkCol) =>
      Object.values(colMap).some((m) => m.destCn === pkCol.column_name),
    );

    for await (const sourceRow of handler.streamRows(
      readStream,
      parserConfig,
      spec.columns ?? [],
      spec.sheetName,
    )) {
      totalRows++;
      const rowErrors: ImportPreCheckError[] = [];

      const dbRow: Record<string, any> = {};
      for (const [srcCol, mapping] of Object.entries(colMap)) {
        const raw = sourceRow[srcCol];
        const value =
          raw === '' || raw === undefined || raw === null ? null : raw;

        if (mapping.uidt === UITypes.Checkbox) {
          dbRow[mapping.destCn] = getCheckboxValue(value);
        } else if (
          mapping.uidt === UITypes.SingleSelect ||
          mapping.uidt === UITypes.MultiSelect
        ) {
          dbRow[mapping.destCn] = (value ?? '').toString().trim() || null;
        } else {
          dbRow[mapping.destCn] = value;
        }
      }

      for (const [srcCol, mapping] of Object.entries(colMap)) {
        const column = mapping.column;
        const value = dbRow[mapping.destCn];

        if (column.rqd === true) {
          if (
            value === null ||
            value === undefined ||
            (typeof value === 'string' && value.trim() === '')
          ) {
            rowErrors.push({
              rowNumber: totalRows,
              columnName: column.title,
              errorType: ImportPreCheckErrorType.REQUIRED_FIELD_MISSING,
              message: `Required field '${column.title}' is missing or empty`,
              value,
            });
            errorSummary.requiredFieldMissing++;
          }
        }

        if (value !== null && value !== undefined) {
          const typeError = this.validateFieldType(value, mapping.uidt, column);
          if (typeError) {
            rowErrors.push({
              rowNumber: totalRows,
              columnName: column.title,
              errorType: ImportPreCheckErrorType.FIELD_TYPE_MISMATCH,
              message: typeError,
              value,
            });
            errorSummary.fieldTypeMismatch++;
          }
        }

        if (options.checkUniqueConstraints !== false && (column.un === true || column.unique === true)) {
          const normalizedValue = this.normalizeUniqueValue(value, mapping.uidt);
          if (normalizedValue !== null && normalizedValue !== undefined) {
            if (uniqueValuesInCsv[mapping.destCn].has(normalizedValue)) {
              rowErrors.push({
                rowNumber: totalRows,
                columnName: column.title,
                errorType: ImportPreCheckErrorType.UNIQUE_CONSTRAINT_VIOLATION,
                message: `Duplicate value in CSV for unique field '${column.title}': ${value}`,
                value,
              });
              errorSummary.uniqueConstraintViolation++;
            } else {
              uniqueValuesInCsv[mapping.destCn].add(normalizedValue);
            }

            if (uniqueValuesInDb[mapping.destCn]?.has(normalizedValue)) {
              rowErrors.push({
                rowNumber: totalRows,
                columnName: column.title,
                errorType: ImportPreCheckErrorType.UNIQUE_CONSTRAINT_VIOLATION,
                message: `Value already exists in database for unique field '${column.title}': ${value}`,
                value,
              });
              errorSummary.uniqueConstraintViolation++;
            }
          }
        }
      }

      if (viewFilter.length > 0 && options.checkFilterRules !== false) {
        const dataForFilter: Record<string, any> = {};
        for (const col of tableColumns) {
          const mappedValue = dbRow[col.column_name];
          dataForFilter[col.title!] = mappedValue ?? null;
        }

        try {
          const passesFilter = validateRowFilters({
            filters: viewFilter,
            data: dataForFilter,
            columns: tableColumns.map((c) => ({
              ...c,
              colOptions: c.colOptions as any,
            })),
            client: model.getClientType(),
            metas: {},
            baseId,
            options: {
              currentUser: req.user
                ? {
                    id: req.user.id!,
                    email: req.user.email!,
                  }
                : undefined,
            },
          });

          if (!passesFilter) {
            rowErrors.push({
              rowNumber: totalRows,
              errorType: ImportPreCheckErrorType.FILTER_RULE_VIOLATION,
              message: `Row does not match the view filter rules`,
              value: dbRow,
            });
            errorSummary.filterRuleViolation++;
          }
        } catch (err: any) {
          this.logger.warn(
            `Filter validation error for row ${totalRows}: ${err.message}`,
          );
        }
      }

      if (rowErrors.length > 0) {
        rowsFailed++;
        if (errors.length < MAX_ERROR_SAMPLES) {
          errors.push(...rowErrors);
        }
      } else {
        if (options.detectUpdates !== false && hasPrimaryKeyMapping) {
          const primaryKeyValues: Record<string, any> = {};
          let allPkProvided = true;
          for (const pkCol of primaryKeyColumns) {
            const pkValue = dbRow[pkCol.column_name];
            if (pkValue === null || pkValue === undefined) {
              allPkProvided = false;
              break;
            }
            primaryKeyValues[pkCol.column_name] = pkValue;
          }

          if (allPkProvided) {
            const exists = await this.checkRecordExists(
              context,
              model,
              primaryKeyValues,
            );
            if (exists) {
              rowsToUpdate++;
            } else {
              rowsToInsert++;
            }
          } else {
            rowsToInsert++;
          }
        } else {
          rowsToInsert++;
        }
      }
    }

    return {
      sheetName: spec.sheetName,
      tableId: spec.tableId,
      tableName: spec.tableName,
      totalRows,
      rowsToInsert,
      rowsToUpdate,
      rowsFailed,
      errors: errors.slice(0, MAX_ERROR_SAMPLES),
      errorSummary,
    };
  }

  private validateFieldType(
    value: any,
    uidt: UITypes,
    column: Column,
  ): string | null {
    if (value === null || value === undefined) {
      return null;
    }

    const strValue = String(value);

    switch (uidt) {
      case UITypes.Number:
      case UITypes.Decimal:
        if (isNaN(Number(value)) || !isFinite(Number(value))) {
          return `Invalid ${uidt === UITypes.Number ? 'Number' : 'Decimal'} value: ${value}`;
        }
        break;

      case UITypes.Date:
      case UITypes.DateTime:
      case UITypes.CreatedTime:
      case UITypes.LastModifiedTime:
        if (isNaN(Date.parse(strValue)) && strValue.trim() !== '') {
          return `Invalid date/time value: ${value}`;
        }
        break;

      case UITypes.Email:
        const emailRegex =
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(strValue)) {
          return `Invalid email format: ${value}`;
        }
        break;

      case UITypes.URL:
        try {
          new URL(strValue);
        } catch {
          return `Invalid URL format: ${value}`;
        }
        break;

      case UITypes.Checkbox:
        if (
          typeof value !== 'boolean' &&
          strValue !== '' &&
          strValue !== 'true' &&
          strValue !== 'false' &&
          strValue !== '1' &&
          strValue !== '0' &&
          strValue !== 'yes' &&
          strValue !== 'no' &&
          strValue !== 'on' &&
          strValue !== 'off'
        ) {
          return `Invalid checkbox value: ${value}`;
        }
        break;

      case UITypes.Rating:
        const ratingNum = Number(value);
        if (isNaN(ratingNum) || ratingNum < 0 || ratingNum > 5) {
          return `Rating must be between 0 and 5: ${value}`;
        }
        break;

      case UITypes.Duration:
        if (isNaN(Number(value)) && strValue.trim() !== '') {
          return `Invalid duration value: ${value}`;
        }
        break;

      case UITypes.Percent:
        const percentNum = Number(value);
        if (isNaN(percentNum)) {
          return `Invalid percent value: ${value}`;
        }
        break;

      case UITypes.Currency:
        if (isNaN(Number(value))) {
          return `Invalid currency value: ${value}`;
        }
        break;

      case UITypes.PhoneNumber:
        if (strValue.trim() === '') break;
        const phoneRegex = /^[\d\s\-\+\(\)\.\#\*]+$/;
        if (!phoneRegex.test(strValue)) {
          return `Invalid phone number format: ${value}`;
        }
        break;

      case UITypes.Year:
        const yearNum = Number(value);
        if (isNaN(yearNum) || !Number.isInteger(yearNum) || yearNum < 1000 || yearNum > 9999) {
          return `Invalid year value (must be 4-digit): ${value}`;
        }
        break;

      case UITypes.Time:
        const timeRegex =
          /^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([APap][Mm]))?$/;
        if (strValue.trim() !== '' && !timeRegex.test(strValue)) {
          return `Invalid time format (expected HH:MM or HH:MM:SS): ${value}`;
        }
        break;

      case UITypes.AutoNumber:
        if (strValue.trim() !== '') {
          return `AutoNumber field is auto-generated and should be empty: ${value}`;
        }
        break;

      case UITypes.SingleSelect:
      case UITypes.MultiSelect:
        const colOptions = column.colOptions as any;
        if (colOptions?.options) {
          const validOptions = colOptions.options.map((opt: any) =>
            String(opt.title).toLowerCase(),
          );
          const valuesToCheck = uidt === UITypes.MultiSelect
            ? strValue.split(',').map((v) => v.trim().toLowerCase())
            : [strValue.trim().toLowerCase()];

          for (const val of valuesToCheck) {
            if (val && !validOptions.includes(val)) {
              return `Invalid option '${val}'. Valid options: ${validOptions.join(', ')}`;
            }
          }
        }
        break;
    }

    return null;
  }

  private normalizeUniqueValue(value: any, uidt: UITypes): any {
    if (value === null || value === undefined) {
      return null;
    }

    switch (uidt) {
      case UITypes.Number:
      case UITypes.Decimal:
      case UITypes.Rating:
      case UITypes.Percent:
      case UITypes.Currency:
        const num = Number(value);
        return isNaN(num) ? String(value) : num;

      case UITypes.Date:
      case UITypes.DateTime:
      case UITypes.CreatedTime:
      case UITypes.LastModifiedTime:
        const date = new Date(value);
        return isNaN(date.getTime()) ? String(value) : date.toISOString();

      case UITypes.Boolean:
      case UITypes.Checkbox:
        return Boolean(value);

      default:
        return String(value);
    }
  }

  private async getExistingUniqueValues(
    context: NcContext,
    model: Model,
    column: Column,
  ): Promise<any[]> {
    try {
      const qb = model.rootKnex(context);
      const results = await qb
        .select(column.column_name)
        .from(model.table_name);
      return results.map((r: any) => r[column.column_name]);
    } catch (err: any) {
      this.logger.warn(
        `Failed to fetch existing unique values for ${column.title}: ${err.message}`,
      );
      return [];
    }
  }

  private async checkRecordExists(
    context: NcContext,
    model: Model,
    primaryKeyValues: Record<string, any>,
  ): Promise<boolean> {
    try {
      const qb = model.rootKnex(context);
      const query = qb
        .count('* as count')
        .from(model.table_name)
        .where(primaryKeyValues)
        .first();

      const result = await query;
      return Number(result?.count || 0) > 0;
    } catch (err: any) {
      this.logger.warn(
        `Failed to check record existence: ${err.message}`,
      );
      return false;
    }
  }

  private async precheckSheetWithData(params: {
    context: NcContext;
    baseId: string;
    sourceId: string;
    importType: FileImportType;
    attachment: Pick<AttachmentReqType, 'path' | 'url'>;
    spec: FileImportSheet;
    parserConfig: FileImportParserConfig;
    options: ImportPreCheckOptions;
    viewFilter: FilterType[];
    view: View | null;
    req: NcRequest;
  }): Promise<SheetPrecheckResultWithData> {
    const {
      context,
      baseId,
      importType,
      attachment,
      spec,
      parserConfig,
      options,
      viewFilter,
      view,
      req,
    } = params;

    const errors: ImportPreCheckError[] = [];
    const failedRows: FailedRowWithData[] = [];
    const errorSummary = {
      requiredFieldMissing: 0,
      fieldTypeMismatch: 0,
      uniqueConstraintViolation: 0,
      filterRuleViolation: 0,
      invalidValue: 0,
    };

    let totalRows = 0;
    let rowsToInsert = 0;
    let rowsToUpdate = 0;
    let rowsFailed = 0;

    const tableId = spec.tableId;
    if (!tableId) {
      errors.push({
        rowNumber: 0,
        errorType: ImportPreCheckErrorType.INVALID_VALUE,
        message: 'Table ID is required for pre-check when importing to existing table',
      });
      errorSummary.invalidValue++;
      return {
        sheetResult: {
          sheetName: spec.sheetName,
          tableId: spec.tableId,
          tableName: spec.tableName,
          totalRows: 0,
          rowsToInsert: 0,
          rowsToUpdate: 0,
          rowsFailed: 0,
          errors,
          errorSummary,
        },
        failedRows: [],
      };
    }

    const model = await Model.get(context, tableId);
    if (!model) NcError.tableNotFound(tableId);
    await model.getColumns(context);

    const tableColumns = model.columns as Column[];
    const findDest = (name: string) =>
      tableColumns.find(
        (c) => c.column_name === name || c.title === name,
      );

    const colMap: Record<string, ColumnMapEntry> = {};
    if (spec.columnMapping) {
      for (const m of spec.columnMapping) {
        if (!m.enabled) continue;
        const src = (spec.columns ?? []).find(
          (c) => c.column_name === m.sourceCn || c.title === m.sourceCn,
        );
        const dest = findDest(m.destCn);
        if (src && dest) {
          colMap[src.column_name] = {
            destCn: dest.column_name,
            uidt: dest.uidt as UITypes,
            column: dest,
          };
        }
      }
    } else {
      for (const col of spec.columns ?? []) {
        const dest = findDest(col.column_name) ?? findDest(col.title);
        if (dest) {
          colMap[col.column_name] = {
            destCn: dest.column_name,
            uidt: dest.uidt as UITypes,
            column: dest,
          };
        }
      }
    }

    const uniqueColumns = tableColumns.filter(
      (c) => c.un === true || c.unique === true,
    );

    const uniqueValuesInCsv: Record<string, Set<any>> = {};
    for (const col of uniqueColumns) {
      uniqueValuesInCsv[col.column_name] = new Set();
    }

    const uniqueValuesInDb: Record<string, Set<any>> = {};
    if (options.checkUniqueConstraints !== false && uniqueColumns.length > 0) {
      for (const col of uniqueColumns) {
        const existingValues = await this.getExistingUniqueValues(
          context,
          model,
          col,
        );
        uniqueValuesInDb[col.column_name] = new Set(existingValues);
      }
    }

    const readStream = await openImportAttachmentStream(
      importType,
      attachment,
      parserConfig?.encoding,
    );
    const handler = getImportHandler(importType);

    const primaryKeyColumns = tableColumns.filter((c) => c.pk === true);
    const hasPrimaryKeyMapping = primaryKeyColumns.some((pkCol) =>
      Object.values(colMap).some((m) => m.destCn === pkCol.column_name),
    );

    for await (const sourceRow of handler.streamRows(
      readStream,
      parserConfig,
      spec.columns ?? [],
      spec.sheetName,
    )) {
      totalRows++;
      const rowErrors: ImportPreCheckError[] = [];

      const dbRow: Record<string, any> = {};
      for (const [srcCol, mapping] of Object.entries(colMap)) {
        const raw = sourceRow[srcCol];
        const value =
          raw === '' || raw === undefined || raw === null ? null : raw;

        if (mapping.uidt === UITypes.Checkbox) {
          dbRow[mapping.destCn] = getCheckboxValue(value);
        } else if (
          mapping.uidt === UITypes.SingleSelect ||
          mapping.uidt === UITypes.MultiSelect
        ) {
          dbRow[mapping.destCn] = (value ?? '').toString().trim() || null;
        } else {
          dbRow[mapping.destCn] = value;
        }
      }

      for (const [srcCol, mapping] of Object.entries(colMap)) {
        const column = mapping.column;
        const value = dbRow[mapping.destCn];

        if (column.rqd === true) {
          if (
            value === null ||
            value === undefined ||
            (typeof value === 'string' && value.trim() === '')
          ) {
            rowErrors.push({
              rowNumber: totalRows,
              columnName: column.title,
              errorType: ImportPreCheckErrorType.REQUIRED_FIELD_MISSING,
              message: `Required field '${column.title}' is missing or empty`,
              value,
            });
            errorSummary.requiredFieldMissing++;
          }
        }

        if (value !== null && value !== undefined) {
          const typeError = this.validateFieldType(value, mapping.uidt, column);
          if (typeError) {
            rowErrors.push({
              rowNumber: totalRows,
              columnName: column.title,
              errorType: ImportPreCheckErrorType.FIELD_TYPE_MISMATCH,
              message: typeError,
              value,
            });
            errorSummary.fieldTypeMismatch++;
          }
        }

        if (options.checkUniqueConstraints !== false && (column.un === true || column.unique === true)) {
          const normalizedValue = this.normalizeUniqueValue(value, mapping.uidt);
          if (normalizedValue !== null && normalizedValue !== undefined) {
            if (uniqueValuesInCsv[mapping.destCn].has(normalizedValue)) {
              rowErrors.push({
                rowNumber: totalRows,
                columnName: column.title,
                errorType: ImportPreCheckErrorType.UNIQUE_CONSTRAINT_VIOLATION,
                message: `Duplicate value in CSV for unique field '${column.title}': ${value}`,
                value,
              });
              errorSummary.uniqueConstraintViolation++;
            } else {
              uniqueValuesInCsv[mapping.destCn].add(normalizedValue);
            }

            if (uniqueValuesInDb[mapping.destCn]?.has(normalizedValue)) {
              rowErrors.push({
                rowNumber: totalRows,
                columnName: column.title,
                errorType: ImportPreCheckErrorType.UNIQUE_CONSTRAINT_VIOLATION,
                message: `Value already exists in database for unique field '${column.title}': ${value}`,
                value,
              });
              errorSummary.uniqueConstraintViolation++;
            }
          } else {
            if (column.rqd === true && (value === null || value === undefined || (typeof value === 'string' && value.trim() === ''))) {
              // 这个已经在 required field check 中处理了
            }
          }
        }
      }

      if (viewFilter.length > 0 && options.checkFilterRules !== false) {
        const dataForFilter: Record<string, any> = {};
        for (const col of tableColumns) {
          const mappedValue = dbRow[col.column_name];
          dataForFilter[col.title!] = mappedValue ?? null;
        }

        try {
          const passesFilter = validateRowFilters({
            filters: viewFilter,
            data: dataForFilter,
            columns: tableColumns.map((c) => ({
              ...c,
              colOptions: c.colOptions as any,
            })),
            client: model.getClientType(),
            metas: {},
            baseId,
            options: {
              currentUser: req.user
                ? {
                    id: req.user.id!,
                    email: req.user.email!,
                  }
                : undefined,
            },
          });

          if (!passesFilter) {
            rowErrors.push({
              rowNumber: totalRows,
              errorType: ImportPreCheckErrorType.FILTER_RULE_VIOLATION,
              message: `Row does not match the view filter rules`,
              value: dbRow,
            });
            errorSummary.filterRuleViolation++;
          }
        } catch (err: any) {
          this.logger.warn(
            `Filter validation error for row ${totalRows}: ${err.message}`,
          );
        }
      }

      if (rowErrors.length > 0) {
        rowsFailed++;
        failedRows.push({
          rowNumber: totalRows,
          originalRow: { ...sourceRow },
          mappedRow: { ...dbRow },
          errors: [...rowErrors],
        });
        if (errors.length < MAX_ERROR_SAMPLES) {
          errors.push(...rowErrors);
        }
      } else {
        if (options.detectUpdates !== false && hasPrimaryKeyMapping) {
          const primaryKeyValues: Record<string, any> = {};
          let allPkProvided = true;
          for (const pkCol of primaryKeyColumns) {
            const pkValue = dbRow[pkCol.column_name];
            if (pkValue === null || pkValue === undefined) {
              allPkProvided = false;
              break;
            }
            primaryKeyValues[pkCol.column_name] = pkValue;
          }

          if (allPkProvided) {
            const exists = await this.checkRecordExists(
              context,
              model,
              primaryKeyValues,
            );
            if (exists) {
              rowsToUpdate++;
            } else {
              rowsToInsert++;
            }
          } else {
            rowsToInsert++;
          }
        } else {
          rowsToInsert++;
        }
      }
    }

    return {
      sheetResult: {
        sheetName: spec.sheetName,
        tableId: spec.tableId,
        tableName: spec.tableName,
        totalRows,
        rowsToInsert,
        rowsToUpdate,
        rowsFailed,
        errors: errors.slice(0, MAX_ERROR_SAMPLES),
        errorSummary,
      },
      failedRows,
    };
  }

  private generateFailedRowsCsvContent(
    spec: FileImportSheet,
    failedRows: FailedRowWithData[],
    includeErrors: boolean = true,
  ): string {
    const sourceColumns = spec.columns ?? [];
    const headers = sourceColumns.map((c) => c.title || c.column_name);

    if (includeErrors) {
      headers.push('__errors__');
    }

    const rows: string[][] = [];
    rows.push(headers);

    for (const failedRow of failedRows) {
      const rowValues: string[] = [];
      for (const col of sourceColumns) {
        const value = failedRow.originalRow[col.column_name];
        rowValues.push(value !== null && value !== undefined ? String(value) : '');
      }

      if (includeErrors) {
        const errorMessages = failedRow.errors.map((e) => {
          const columnPart = e.columnName ? `[${e.columnName}] ` : '';
          const errorType = this.formatErrorType(e.errorType);
          return `${columnPart}${errorType}: ${e.message}`;
        }).join('; ');
        rowValues.push(errorMessages);
      }

      rows.push(rowValues);
    }

    return Papa.unparse(rows, {
      delimiter: ',',
      quotes: true,
    });
  }

  private formatErrorType(errorType: ImportPreCheckErrorType): string {
    const labels: Record<ImportPreCheckErrorType, string> = {
      [ImportPreCheckErrorType.REQUIRED_FIELD_MISSING]: 'Required Field Missing',
      [ImportPreCheckErrorType.FIELD_TYPE_MISMATCH]: 'Field Type Mismatch',
      [ImportPreCheckErrorType.UNIQUE_CONSTRAINT_VIOLATION]: 'Unique Constraint Violation',
      [ImportPreCheckErrorType.FILTER_RULE_VIOLATION]: 'Filter Rule Violation',
      [ImportPreCheckErrorType.INVALID_VALUE]: 'Invalid Value',
    };
    return labels[errorType] || errorType;
  }

  async exportFailedRowsToCsv(
    context: NcContext,
    params: {
      baseId: string;
      sourceId: string;
      importType?: FileImportType;
      attachment: Pick<AttachmentReqType, 'path' | 'url'>;
      sheets: FileImportSheet[];
      parserConfig: FileImportParserConfig;
      options?: ImportPreCheckOptions;
      includeErrors?: boolean;
      sheetIndex?: number;
      req: NcRequest;
    },
  ): Promise<{
    csvContent: string;
    fileName: string;
    totalFailedRows: number;
  }> {
    const {
      baseId,
      sourceId,
      attachment,
      sheets,
      options = {},
      includeErrors = true,
      sheetIndex,
      req,
    } = params;
    const importType = params.importType || 'csv';

    const source = await Source.get(context, sourceId);
    if (!source) NcError.sourceNotFound(sourceId);

    const viewId = options.viewId;
    let viewFilter: FilterType[] = [];
    let view: View | null = null;

    if (viewId && options.checkFilterRules !== false) {
      view = await View.get(context, viewId);
      if (!view) NcError.viewNotFound(viewId);

      const filterModel = await Filter.getOrCreateViewFilter(
        context,
        viewId,
      );
      if (filterModel && filterModel.children) {
        viewFilter = filterModel.children as FilterType[];
      }
    }

    const sheetsToProcess = sheetIndex !== undefined
      ? [sheets[sheetIndex]].filter(Boolean)
      : sheets;

    if (sheetsToProcess.length === 0) {
      return {
        csvContent: '',
        fileName: 'failed_rows.csv',
        totalFailedRows: 0,
      };
    }

    const allFailedRows: FailedRowWithData[] = [];
    let allSourceColumns: FileImportSheet['columns'] = [];

    for (let i = 0; i < sheetsToProcess.length; i++) {
      const spec = sheetsToProcess[i];
      const result = await this.precheckSheetWithData({
        context,
        baseId,
        sourceId,
        importType,
        attachment,
        spec,
        parserConfig: params.parserConfig,
        options,
        viewFilter,
        view,
        req,
      });

      if (i === 0) {
        allSourceColumns = spec.columns ?? [];
      }

      for (const failedRow of result.failedRows) {
        allFailedRows.push(failedRow);
      }
    }

    if (allFailedRows.length === 0) {
      return {
        csvContent: '',
        fileName: 'failed_rows.csv',
        totalFailedRows: 0,
      };
    }

    const firstSheet = sheetsToProcess[0];
    const sheetName = firstSheet.sheetName || firstSheet.tableName || 'data';
    const safeSheetName = sheetName.replace(/[^a-zA-Z0-9_\-]/g, '_');
    const fileName = `failed_rows_${safeSheetName}.csv`;

    const consolidatedSpec: FileImportSheet = {
      sheetName: firstSheet.sheetName,
      tableName: firstSheet.tableName,
      tableId: firstSheet.tableId,
      columns: allSourceColumns,
    };

    const csvContent = this.generateFailedRowsCsvContent(
      consolidatedSpec,
      allFailedRows,
      includeErrors,
    );

    return {
      csvContent,
      fileName,
      totalFailedRows: allFailedRows.length,
    };
  }
}
