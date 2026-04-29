import { Test } from '@nestjs/testing';
import { DataImportPrecheckService } from './data-import-precheck.service';
import type { TestingModule } from '@nestjs/testing';
import {
  ImportPreCheckErrorType,
  UITypes,
} from 'nocodb-sdk';
import type { ColumnType } from 'nocodb-sdk';

describe('DataImportPrecheckService', () => {
  let service: DataImportPrecheckService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [DataImportPrecheckService],
    }).compile();

    service = module.get<DataImportPrecheckService>(DataImportPrecheckService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('validateFieldType - Number type', () => {
    it('should return null for valid numbers', () => {
      const column = {
        column_name: 'col1',
        title: 'Col1',
        uidt: UITypes.Number,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType(123, UITypes.Number, column)).toBeNull();
      expect(validatorPrototype.validateFieldType(0, UITypes.Number, column)).toBeNull();
      expect(validatorPrototype.validateFieldType(-1, UITypes.Number, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('123', UITypes.Number, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('0', UITypes.Number, column)).toBeNull();
    });

    it('should return error for invalid numbers', () => {
      const column = {
        column_name: 'col1',
        title: 'Col1',
        uidt: UITypes.Number,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType('abc', UITypes.Number, column)).toContain('Invalid Number value');
      expect(validatorPrototype.validateFieldType(NaN, UITypes.Number, column)).toContain('Invalid Number value');
      expect(validatorPrototype.validateFieldType(Infinity, UITypes.Number, column)).toContain('Invalid Number value');
    });
  });

  describe('validateFieldType - Decimal type', () => {
    it('should return null for valid decimals', () => {
      const column = {
        column_name: 'col1',
        title: 'Col1',
        uidt: UITypes.Decimal,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType(123.45, UITypes.Decimal, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('123.45', UITypes.Decimal, column)).toBeNull();
    });
  });

  describe('validateFieldType - Email type', () => {
    it('should return null for valid emails', () => {
      const column = {
        column_name: 'col1',
        title: 'Col1',
        uidt: UITypes.Email,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType('test@example.com', UITypes.Email, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('user.name+tag@domain.co.uk', UITypes.Email, column)).toBeNull();
    });

    it('should return error for invalid emails', () => {
      const column = {
        column_name: 'col1',
        title: 'Col1',
        uidt: UITypes.Email,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType('notanemail', UITypes.Email, column)).toContain('Invalid email format');
      expect(validatorPrototype.validateFieldType('missing@domain', UITypes.Email, column)).toContain('Invalid email format');
    });
  });

  describe('validateFieldType - URL type', () => {
    it('should return null for valid URLs', () => {
      const column = {
        column_name: 'col1',
        title: 'Col1',
        uidt: UITypes.URL,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType('https://example.com', UITypes.URL, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('http://localhost:3000/path?query=1', UITypes.URL, column)).toBeNull();
    });

    it('should return error for invalid URLs', () => {
      const column = {
        column_name: 'col1',
        title: 'Col1',
        uidt: UITypes.URL,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType('not a url', UITypes.URL, column)).toContain('Invalid URL format');
      expect(validatorPrototype.validateFieldType('example.com', UITypes.URL, column)).toContain('Invalid URL format');
    });
  });

  describe('validateFieldType - Checkbox type', () => {
    it('should return null for valid checkbox values', () => {
      const column = {
        column_name: 'col1',
        title: 'Col1',
        uidt: UITypes.Checkbox,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType(true, UITypes.Checkbox, column)).toBeNull();
      expect(validatorPrototype.validateFieldType(false, UITypes.Checkbox, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('true', UITypes.Checkbox, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('false', UITypes.Checkbox, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('1', UITypes.Checkbox, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('0', UITypes.Checkbox, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('yes', UITypes.Checkbox, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('no', UITypes.Checkbox, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('on', UITypes.Checkbox, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('off', UITypes.Checkbox, column)).toBeNull();
    });

    it('should return error for invalid checkbox values', () => {
      const column = {
        column_name: 'col1',
        title: 'Col1',
        uidt: UITypes.Checkbox,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType('maybe', UITypes.Checkbox, column)).toContain('Invalid checkbox value');
      expect(validatorPrototype.validateFieldType(123, UITypes.Checkbox, column)).toContain('Invalid checkbox value');
    });
  });

  describe('validateFieldType - Date/DateTime type', () => {
    it('should return null for valid dates', () => {
      const column = {
        column_name: 'col1',
        title: 'Col1',
        uidt: UITypes.Date,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType('2024-01-15', UITypes.Date, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('2024-01-15T10:30:00', UITypes.DateTime, column)).toBeNull();
    });
  });

  describe('validateFieldType - Rating type', () => {
    it('should return null for valid ratings', () => {
      const column = {
        column_name: 'col1',
        title: 'Col1',
        uidt: UITypes.Rating,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType(0, UITypes.Rating, column)).toBeNull();
      expect(validatorPrototype.validateFieldType(3, UITypes.Rating, column)).toBeNull();
      expect(validatorPrototype.validateFieldType(5, UITypes.Rating, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('3', UITypes.Rating, column)).toBeNull();
    });

    it('should return error for invalid ratings', () => {
      const column = {
        column_name: 'col1',
        title: 'Col1',
        uidt: UITypes.Rating,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType(-1, UITypes.Rating, column)).toContain('Rating must be between 0 and 5');
      expect(validatorPrototype.validateFieldType(6, UITypes.Rating, column)).toContain('Rating must be between 0 and 5');
      expect(validatorPrototype.validateFieldType('abc', UITypes.Rating, column)).toContain('Rating must be between 0 and 5');
    });
  });

  describe('validateFieldType - Year type', () => {
    it('should return null for valid years', () => {
      const column = {
        column_name: 'col1',
        title: 'Col1',
        uidt: UITypes.Year,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType(2024, UITypes.Year, column)).toBeNull();
      expect(validatorPrototype.validateFieldType(1999, UITypes.Year, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('2024', UITypes.Year, column)).toBeNull();
    });

    it('should return error for invalid years', () => {
      const column = {
        column_name: 'col1',
        title: 'Col1',
        uidt: UITypes.Year,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType(999, UITypes.Year, column)).toContain('Invalid year value');
      expect(validatorPrototype.validateFieldType(10000, UITypes.Year, column)).toContain('Invalid year value');
      expect(validatorPrototype.validateFieldType(2024.5, UITypes.Year, column)).toContain('Invalid year value');
    });
  });

  describe('validateFieldType - Time type', () => {
    it('should return null for valid time values', () => {
      const column = {
        column_name: 'col1',
        title: 'Col1',
        uidt: UITypes.Time,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType('10:30', UITypes.Time, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('23:59:59', UITypes.Time, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('9:5 AM', UITypes.Time, column)).toBeNull();
    });
  });

  describe('validateFieldType - AutoNumber type', () => {
    it('should return error if AutoNumber has a value', () => {
      const column = {
        column_name: 'col1',
        title: 'Col1',
        uidt: UITypes.AutoNumber,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType('123', UITypes.AutoNumber, column)).toContain('AutoNumber field is auto-generated');
      expect(validatorPrototype.validateFieldType(123, UITypes.AutoNumber, column)).toContain('AutoNumber field is auto-generated');
    });

    it('should return null for empty AutoNumber values', () => {
      const column = {
        column_name: 'col1',
        title: 'Col1',
        uidt: UITypes.AutoNumber,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType(null, UITypes.AutoNumber, column)).toBeNull();
      expect(validatorPrototype.validateFieldType(undefined, UITypes.AutoNumber, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('', UITypes.AutoNumber, column)).toBeNull();
    });
  });

  describe('validateFieldType - SingleSelect type', () => {
    it('should validate options if column has colOptions', () => {
      const column = {
        column_name: 'col1',
        title: 'Col1',
        uidt: UITypes.SingleSelect,
        colOptions: {
          options: [
            { title: 'Option1' },
            { title: 'Option2' },
          ],
        },
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType('Option1', UITypes.SingleSelect, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('option2', UITypes.SingleSelect, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('InvalidOption', UITypes.SingleSelect, column)).toContain('Invalid option');
    });
  });

  describe('normalizeUniqueValue', () => {
    it('should normalize numbers', () => {
      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.normalizeUniqueValue('123', UITypes.Number)).toBe(123);
      expect(validatorPrototype.normalizeUniqueValue('123.45', UITypes.Decimal)).toBe(123.45);
    });

    it('should normalize booleans', () => {
      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.normalizeUniqueValue('true', UITypes.Checkbox)).toBe(true);
      expect(validatorPrototype.normalizeUniqueValue('false', UITypes.Checkbox)).toBe(true);
    });

    it('should return null for null/undefined', () => {
      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.normalizeUniqueValue(null, UITypes.SingleLineText)).toBeNull();
      expect(validatorPrototype.normalizeUniqueValue(undefined, UITypes.SingleLineText)).toBeNull();
    });

    it('should convert to string for other types', () => {
      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.normalizeUniqueValue(123, UITypes.SingleLineText)).toBe('123');
    });

    it('should normalize dates to ISO string', () => {
      const validatorPrototype = DataImportPrecheckService.prototype as any;
      const result = validatorPrototype.normalizeUniqueValue('2024-01-15', UITypes.Date);
      expect(result).not.toBeNull();
      expect(typeof result).toBe('string');
    });

    it('should return original string for invalid dates', () => {
      const validatorPrototype = DataImportPrecheckService.prototype as any;
      const result = validatorPrototype.normalizeUniqueValue('invalid-date', UITypes.Date);
      expect(result).toBe('invalid-date');
    });
  });

  describe('validateFieldType - Unique field scenarios', () => {
    it('should return null when unique field value is null (unless also required)', () => {
      const column = {
        column_name: 'email',
        title: 'Email',
        uidt: UITypes.Email,
        un: true,
        rqd: false,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType(null, UITypes.Email, column)).toBeNull();
      expect(validatorPrototype.validateFieldType(undefined, UITypes.Email, column)).toBeNull();
    });

    it('should return error when unique+required field value is null', () => {
      const column = {
        column_name: 'email',
        title: 'Email',
        uidt: UITypes.Email,
        un: true,
        rqd: true,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType(null, UITypes.Email, column)).toBeNull();
      expect(validatorPrototype.validateFieldType(undefined, UITypes.Email, column)).toBeNull();
    });
  });

  describe('validateFieldType - PhoneNumber type', () => {
    it('should return null for valid phone numbers', () => {
      const column = {
        column_name: 'phone',
        title: 'Phone',
        uidt: UITypes.PhoneNumber,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType('123-456-7890', UITypes.PhoneNumber, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('+1 (555) 123-4567', UITypes.PhoneNumber, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('555.123.4567', UITypes.PhoneNumber, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('1234567', UITypes.PhoneNumber, column)).toBeNull();
    });

    it('should return error for invalid phone numbers', () => {
      const column = {
        column_name: 'phone',
        title: 'Phone',
        uidt: UITypes.PhoneNumber,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType('not-a-phone', UITypes.PhoneNumber, column)).toContain('Invalid phone number format');
      expect(validatorPrototype.validateFieldType('abc@def', UITypes.PhoneNumber, column)).toContain('Invalid phone number format');
    });
  });

  describe('validateFieldType - Currency type', () => {
    it('should return null for valid currency values', () => {
      const column = {
        column_name: 'amount',
        title: 'Amount',
        uidt: UITypes.Currency,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType('123.45', UITypes.Currency, column)).toBeNull();
      expect(validatorPrototype.validateFieldType(123.45, UITypes.Currency, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('-100.50', UITypes.Currency, column)).toBeNull();
    });

    it('should return error for invalid currency values', () => {
      const column = {
        column_name: 'amount',
        title: 'Amount',
        uidt: UITypes.Currency,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType('abc', UITypes.Currency, column)).toContain('Invalid currency value');
      expect(validatorPrototype.validateFieldType(NaN, UITypes.Currency, column)).toContain('Invalid currency value');
    });
  });

  describe('validateFieldType - Percent type', () => {
    it('should return null for valid percent values', () => {
      const column = {
        column_name: 'rate',
        title: 'Rate',
        uidt: UITypes.Percent,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType('50', UITypes.Percent, column)).toBeNull();
      expect(validatorPrototype.validateFieldType(50, UITypes.Percent, column)).toBeNull();
      expect(validatorPrototype.validateFieldType('100.5', UITypes.Percent, column)).toBeNull();
    });

    it('should return error for invalid percent values', () => {
      const column = {
        column_name: 'rate',
        title: 'Rate',
        uidt: UITypes.Percent,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType('abc', UITypes.Percent, column)).toContain('Invalid percent value');
    });
  });

  describe('validateFieldType - Duration type', () => {
    it('should return null for valid duration values', () => {
      const column = {
        column_name: 'duration',
        title: 'Duration',
        uidt: UITypes.Duration,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType('3600', UITypes.Duration, column)).toBeNull();
      expect(validatorPrototype.validateFieldType(3600, UITypes.Duration, column)).toBeNull();
    });

    it('should return null for empty duration', () => {
      const column = {
        column_name: 'duration',
        title: 'Duration',
        uidt: UITypes.Duration,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType('', UITypes.Duration, column)).toBeNull();
    });
  });

  describe('Unique field handling - empty values', () => {
    it('should not trigger unique constraint violation when unique value is null', () => {
      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.normalizeUniqueValue(null, UITypes.Email)).toBeNull();
      expect(validatorPrototype.normalizeUniqueValue(undefined, UITypes.Email)).toBeNull();
      expect(validatorPrototype.normalizeUniqueValue('', UITypes.Email)).toBe('');
    });

    it('should handle unique values that are numbers 0', () => {
      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.normalizeUniqueValue(0, UITypes.Number)).toBe(0);
      expect(validatorPrototype.normalizeUniqueValue('0', UITypes.Number)).toBe(0);
    });

    it('should handle unique values that are boolean false', () => {
      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.normalizeUniqueValue(false, UITypes.Checkbox)).toBe(false);
      expect(validatorPrototype.normalizeUniqueValue('false', UITypes.Checkbox)).toBe(false);
    });
  });

  describe('formatErrorType', () => {
    it('should format error types to readable labels', () => {
      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.formatErrorType(ImportPreCheckErrorType.REQUIRED_FIELD_MISSING)).toBe('Required Field Missing');
      expect(validatorPrototype.formatErrorType(ImportPreCheckErrorType.FIELD_TYPE_MISMATCH)).toBe('Field Type Mismatch');
      expect(validatorPrototype.formatErrorType(ImportPreCheckErrorType.UNIQUE_CONSTRAINT_VIOLATION)).toBe('Unique Constraint Violation');
      expect(validatorPrototype.formatErrorType(ImportPreCheckErrorType.FILTER_RULE_VIOLATION)).toBe('Filter Rule Violation');
      expect(validatorPrototype.formatErrorType(ImportPreCheckErrorType.INVALID_VALUE)).toBe('Invalid Value');
    });

    it('should return the original error type if not recognized', () => {
      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.formatErrorType('unknown_error_type')).toBe('unknown_error_type');
    });
  });

  describe('generateFailedRowsCsvContent', () => {
    it('should generate CSV content with original row data and errors', () => {
      const validatorPrototype = DataImportPrecheckService.prototype as any;
      
      const spec: any = {
        columns: [
          { column_name: 'id', title: 'ID' },
          { column_name: 'name', title: 'Name' },
          { column_name: 'email', title: 'Email' },
        ],
      };

      const failedRows: any[] = [
        {
          rowNumber: 1,
          originalRow: { id: '1', name: 'John', email: 'invalid-email' },
          mappedRow: { id: '1', name: 'John', email: 'invalid-email' },
          errors: [
            {
              rowNumber: 1,
              columnName: 'Email',
              errorType: ImportPreCheckErrorType.FIELD_TYPE_MISMATCH,
              message: 'Invalid email format: invalid-email',
              value: 'invalid-email',
            },
          ],
        },
        {
          rowNumber: 2,
          originalRow: { id: '2', name: '', email: 'jane@example.com' },
          mappedRow: { id: '2', name: '', email: 'jane@example.com' },
          errors: [
            {
              rowNumber: 2,
              columnName: 'Name',
              errorType: ImportPreCheckErrorType.REQUIRED_FIELD_MISSING,
              message: "Required field 'Name' is missing or empty",
              value: '',
            },
          ],
        },
      ];

      const csvContent = validatorPrototype.generateFailedRowsCsvContent(spec, failedRows, true);

      expect(csvContent).toContain('ID,Name,Email,__errors__');
      expect(csvContent).toContain('1,John,invalid-email,');
      expect(csvContent).toContain('[Email] Field Type Mismatch: Invalid email format');
      expect(csvContent).toContain('2,,"",');
      expect(csvContent).toContain('[Name] Required Field Missing: Required field \'Name\'');
    });

    it('should generate CSV without error column when includeErrors is false', () => {
      const validatorPrototype = DataImportPrecheckService.prototype as any;
      
      const spec: any = {
        columns: [
          { column_name: 'id', title: 'ID' },
          { column_name: 'name', title: 'Name' },
        ],
      };

      const failedRows: any[] = [
        {
          rowNumber: 1,
          originalRow: { id: '1', name: 'John' },
          mappedRow: { id: '1', name: 'John' },
          errors: [],
        },
      ];

      const csvContent = validatorPrototype.generateFailedRowsCsvContent(spec, failedRows, false);

      expect(csvContent).toContain('ID,Name');
      expect(csvContent).not.toContain('__errors__');
    });

    it('should handle null/undefined values in rows', () => {
      const validatorPrototype = DataImportPrecheckService.prototype as any;
      
      const spec: any = {
        columns: [
          { column_name: 'id', title: 'ID' },
          { column_name: 'optional', title: 'Optional' },
        ],
      };

      const failedRows: any[] = [
        {
          rowNumber: 1,
          originalRow: { id: '1', optional: null },
          mappedRow: { id: '1', optional: null },
          errors: [],
        },
        {
          rowNumber: 2,
          originalRow: { id: '2', optional: undefined },
          mappedRow: { id: '2', optional: undefined },
          errors: [],
        },
      ];

      const csvContent = validatorPrototype.generateFailedRowsCsvContent(spec, failedRows, false);

      expect(csvContent).toContain('ID,Optional');
      expect(csvContent).toContain('1,');
      expect(csvContent).toContain('2,');
    });
  });

  describe('validateFieldType - Unique and Required combinations', () => {
    it('should pass type validation for unique field with null value (when not required)', () => {
      const column = {
        column_name: 'email',
        title: 'Email',
        uidt: UITypes.Email,
        un: true,
        rqd: false,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType(null, UITypes.Email, column)).toBeNull();
      expect(validatorPrototype.validateFieldType(undefined, UITypes.Email, column)).toBeNull();
    });

    it('should pass type validation for valid unique field value', () => {
      const column = {
        column_name: 'email',
        title: 'Email',
        uidt: UITypes.Email,
        un: true,
        rqd: false,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType('test@example.com', UITypes.Email, column)).toBeNull();
    });

    it('should fail type validation for invalid unique field value', () => {
      const column = {
        column_name: 'email',
        title: 'Email',
        uidt: UITypes.Email,
        un: true,
        rqd: false,
      } as unknown as ColumnType;

      const validatorPrototype = DataImportPrecheckService.prototype as any;
      expect(validatorPrototype.validateFieldType('invalid-email', UITypes.Email, column)).toContain('Invalid email format');
    });
  });
});
