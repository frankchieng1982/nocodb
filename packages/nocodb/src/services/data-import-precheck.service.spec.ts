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
  });
});
