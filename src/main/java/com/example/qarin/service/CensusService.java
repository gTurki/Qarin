package com.example.qarin.service;

import com.example.qarin.web.ApiException;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.DateUtil;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.Period;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/**
 * Reads the employer's member list (Excel or CSV), turns it into the per-class census the request
 * needs, and checks it for the usual data mistakes before insurers price on it.
 * Names are never read: only class, relation, date of birth (or age) and member number.
 */
@Service
public class CensusService {

    public enum Relation { EMPLOYEE, SPOUSE, CHILD, PARENT, OTHER }

    public record ClassCensus(String name, int employees, int spouses, int children, int seniors, int total) {
    }

    public record Issue(String key, String severity, String titleAr, String detailAr, int count, List<Integer> rows) {
    }

    public record CensusResult(String fileName, int total, List<ClassCensus> classes, List<Issue> issues, int skippedRows) {
    }

    private static final String[] HEADERS = {"رقم العضو", "الفئة", "صلة القرابة", "تاريخ الميلاد", "الجنس", "الجنسية"};
    private static final List<DateTimeFormatter> DATE_FORMATS = List.of(
            DateTimeFormatter.ISO_LOCAL_DATE,
            DateTimeFormatter.ofPattern("d/M/yyyy"),
            DateTimeFormatter.ofPattern("d-M-yyyy"),
            DateTimeFormatter.ofPattern("yyyy/M/d"));

    public CensusResult check(MultipartFile file, LocalDate asOf) {
        if (file == null || file.isEmpty()) {
            throw ApiException.badRequest("الملف فارغ");
        }
        String name = file.getOriginalFilename() == null ? "employees" : file.getOriginalFilename();
        List<List<Object>> rows;
        try (InputStream in = file.getInputStream()) {
            rows = name.toLowerCase(Locale.ROOT).endsWith(".csv") ? readCsv(in) : readExcel(in);
        } catch (IOException | RuntimeException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "تعذّر قراءة الملف. استخدموا قالب Excel من المنصة.");
        }
        if (rows.size() < 2) {
            throw ApiException.badRequest("لا يحتوي الملف على أعضاء");
        }
        return analyse(name, rows, asOf == null ? LocalDate.now() : asOf);
    }

    // ------------------------------------------------------------------ analysis

    private CensusResult analyse(String fileName, List<List<Object>> rows, LocalDate asOf) {
        List<Object> header = rows.getFirst();
        int cId = col(header, "رقم", "id", "member");
        int cClass = col(header, "الفئة", "فئة", "class", "category", "plan");
        int cRel = col(header, "صلة", "القرابة", "relation");
        int cDob = col(header, "الميلاد", "birth", "dob");
        int cAge = col(header, "العمر", "age");
        if (cClass < 0 || cRel < 0 || (cDob < 0 && cAge < 0)) {
            throw ApiException.badRequest("يجب أن يحتوي الملف على الأعمدة: الفئة، صلة القرابة، وتاريخ الميلاد أو العمر");
        }

        Map<String, int[]> census = new LinkedHashMap<>(); // employees, spouses, children, seniors
        List<Integer> oldChildren = new ArrayList<>();
        Map<String, Integer> oldChildBands = new TreeMap<>();
        List<Integer> youngEmployees = new ArrayList<>();
        List<Integer> youngSpouses = new ArrayList<>();
        List<Integer> seniors = new ArrayList<>();
        List<Integer> unknownRelation = new ArrayList<>();
        List<Integer> incomplete = new ArrayList<>();
        List<Integer> duplicates = new ArrayList<>();
        List<Integer> futureDob = new ArrayList<>();
        List<Integer> implausibleAge = new ArrayList<>();
        List<Integer> youngParents = new ArrayList<>();
        Map<Integer, Integer> youngEmployeeAges = new TreeMap<>();
        Set<String> seenIds = new HashSet<>();
        int total = 0;

        for (int i = 1; i < rows.size(); i++) {
            List<Object> r = rows.get(i);
            int excelRow = i + 1;
            if (r.stream().allMatch(v -> v == null || v.toString().isBlank())) continue;

            String cls = text(r, cClass);
            Relation rel = relation(text(r, cRel));
            Integer age = cDob >= 0 ? age(cell(r, cDob), asOf) : null;
            if (age == null && cAge >= 0) age = intOrNull(cell(r, cAge));
            if (cls == null || age == null || text(r, cRel) == null) {
                incomplete.add(excelRow);
                continue;
            }
            if (age < 0) {
                futureDob.add(excelRow);
            } else if (age > 100) {
                implausibleAge.add(excelRow);
            }
            String id = cId >= 0 ? text(r, cId) : null;
            if (id != null && !seenIds.add(id)) {
                duplicates.add(excelRow);
            }

            int[] c = census.computeIfAbsent(cls, k -> new int[4]);
            total++;
            if (age > 65) {
                seniors.add(excelRow);
            }
            {
                switch (rel) {
                    case PARENT -> c[3]++;
                    case EMPLOYEE -> c[0]++;
                    case SPOUSE -> c[1]++;
                    case CHILD -> c[2]++;
                    case OTHER -> {
                        c[0]++;
                        unknownRelation.add(excelRow);
                    }
                }
            }
            if (rel == Relation.CHILD && age > 25) {
                oldChildren.add(excelRow);
                oldChildBands.merge(band(age), 1, Integer::sum);
            }
            if (rel == Relation.EMPLOYEE && age >= 0 && age < 18) {
                youngEmployees.add(excelRow);
                youngEmployeeAges.merge(age, 1, Integer::sum);
            }
            if (rel == Relation.PARENT && age >= 0 && age < 35) youngParents.add(excelRow);
            if (rel == Relation.SPOUSE && age < 18) youngSpouses.add(excelRow);
        }

        List<Issue> issues = new ArrayList<>();
        if (!futureDob.isEmpty()) {
            issues.add(new Issue("future_dob", "WARN",
                    futureDob.size() + " " + (futureDob.size() == 1 ? "عضو تاريخ ميلاده" : "أعضاء تاريخ ميلادهم") + " في المستقبل",
                    "تاريخ الميلاد لاحق لتاريخ اليوم، والأرجح أن السنة مدخلة بشكل غير صحيح (هجري بدلًا من ميلادي؟).", futureDob.size(), futureDob));
        }
        if (!implausibleAge.isEmpty()) {
            issues.add(new Issue("implausible_age", "WARN",
                    implausibleAge.size() + " عضو عمره فوق 100 سنة",
                    "يُرجى مراجعة تاريخ الميلاد، إذ يُرجّح وجود خطأ في الإدخال.", implausibleAge.size(), implausibleAge));
        }
        if (!oldChildren.isEmpty()) {
            List<String> parts = new ArrayList<>();
            oldChildBands.forEach((b, n) -> parts.add((n == 1 ? "واحد" : String.valueOf(n)) + " " + b));
            issues.add(new Issue("child_over_25", "WARN",
                    oldChildren.size() + " " + (oldChildren.size() == 1 ? "عضو مسجل" : "أعضاء مسجلين") + " «أطفال» وأعمارهم فوق 25 سنة",
                    String.join("، ", parts) + ". الحد الأقصى لعمر الأبناء 25 سنة، والأرجح أن تصنيفهم غير صحيح (زوج أو والد؟).",
                    oldChildren.size(), oldChildren));
        }
        if (!youngEmployees.isEmpty()) {
            List<String> ages = new ArrayList<>();
            youngEmployeeAges.forEach((a, n) -> ages.add(n == 1 ? "واحد عمره " + years(a) : n + " أعمارهم " + years(a)));
            issues.add(new Issue("employee_under_18", "WARN",
                    (youngEmployees.size() == 1 ? "موظف واحد" : youngEmployees.size() + " موظفين") + " عمره أقل من 18 سنة",
                    String.join("، ", ages) + ". لا يسمح نظام العمل بتوظيف من هم دون 15 سنة، والأرجح أن تاريخ الميلاد غير صحيح أو أن العضو تابع وليس موظفًا.",
                    youngEmployees.size(), youngEmployees));
        }
        if (!youngParents.isEmpty()) {
            issues.add(new Issue("parent_under_35", "WARN",
                    youngParents.size() + " مسجلين «أب/أم» وأعمارهم أقل من 35 سنة",
                    "عمر الوالد أقل من المتوقع. راجعوا صلة القرابة (زوج/زوجة؟) أو تاريخ الميلاد.", youngParents.size(), youngParents));
        }
        if (!youngSpouses.isEmpty()) {
            issues.add(new Issue("spouse_under_18", "WARN",
                    youngSpouses.size() + " زوج/زوجة أعمارهم أقل من 18 سنة",
                    "راجعوا تاريخ الميلاد أو صلة القرابة.", youngSpouses.size(), youngSpouses));
        }
        if (!seniors.isEmpty()) {
            issues.add(new Issue("over_65", "INFO",
                    seniors.size() + (seniors.size() >= 3 && seniors.size() <= 10 ? " أعضاء" : " عضو") + " فوق 65 سنة",
                    "ستطلب شركات التأمين نموذج إفصاح صحي لهم، وتبقى أسعارهم مبدئية حتى استلامه.", seniors.size(), seniors));
        }
        if (!unknownRelation.isEmpty()) {
            issues.add(new Issue("unknown_relation", "WARN",
                    unknownRelation.size() + " عضو بصلة قرابة غير معروفة",
                    "اعتُبروا موظفين مؤقتًا. يُرجى كتابة: موظف، زوج/زوجة، ابن/ابنة، أو أب/أم.", unknownRelation.size(), unknownRelation));
        }
        if (!duplicates.isEmpty()) {
            issues.add(new Issue("duplicate_id", "WARN",
                    duplicates.size() + " رقم عضو مكرر", "نفس العضو مسجل أكثر من مرة.", duplicates.size(), duplicates));
        }
        if (!incomplete.isEmpty()) {
            issues.add(new Issue("incomplete", "WARN",
                    incomplete.size() + " صف ناقص بيانات",
                    "لم تُحتسب: الفئة أو صلة القرابة أو تاريخ الميلاد غير مُدخل.", incomplete.size(), incomplete));
        }

        List<String> noEmployees = census.entrySet().stream().filter(e -> e.getValue()[0] == 0).map(Map.Entry::getKey).toList();
        if (!noEmployees.isEmpty()) {
            issues.add(new Issue("class_without_employees", "WARN",
                    "فئة بدون موظفين: " + String.join("، ", noEmployees),
                    "الفئة تضم تابعين فقط، ويجب أن يُسجَّل التابع على فئة الموظف نفسه. يُرجى مراجعة عمود الفئة.", noEmployees.size(), List.of()));
        }

        List<ClassCensus> classes = new ArrayList<>();
        census.forEach((k, c) -> classes.add(new ClassCensus(k, c[0], c[1], c[2], c[3], c[0] + c[1] + c[2] + c[3])));
        return new CensusResult(fileName, total, classes, issues, incomplete.size());
    }

    private static String years(int n) {
        return n + (n >= 3 && n <= 10 ? " سنوات" : " سنة");
    }

    private static String band(int age) {
        if (age <= 35) return "بين 26 و35";
        if (age <= 45) return "بين 36 و45";
        if (age <= 55) return "بين 46 و55";
        if (age <= 65) return "بين 56 و65";
        return "فوق 65";
    }

    static Relation relation(String raw) {
        if (raw == null) return Relation.OTHER;
        String s = raw.trim().toLowerCase(Locale.ROOT);
        if (s.matches("موظف.*|employee.*|self|principal|e|emp|member")) return Relation.EMPLOYEE;
        if (s.matches("زوج.*|spouse|wife|husband|s")) return Relation.SPOUSE;
        if (s.matches("ابن.*|ابنة.*|بنت.*|طفل.*|child.*|son|daughter|c|kid")) return Relation.CHILD;
        if (s.matches("أب|اب|أم|ام|والد.*|أب/أم|parent.*|father|mother|p")) return Relation.PARENT;
        return Relation.OTHER;
    }

    private static Integer age(Object v, LocalDate asOf) {
        LocalDate d = null;
        if (v instanceof LocalDate ld) {
            d = ld;
        } else if (v != null) {
            String s = v.toString().trim();
            for (DateTimeFormatter f : DATE_FORMATS) {
                try {
                    d = LocalDate.parse(s, f);
                    break;
                } catch (DateTimeParseException ignored) {
                    // try the next format
                }
            }
        }
        return d == null ? null : Period.between(d, asOf).getYears();
    }

    private static int col(List<Object> header, String... keys) {
        for (int i = 0; i < header.size(); i++) {
            String h = header.get(i) == null ? "" : header.get(i).toString().toLowerCase(Locale.ROOT);
            for (String k : keys) {
                if (h.contains(k)) return i;
            }
        }
        return -1;
    }

    private static Object cell(List<Object> r, int i) {
        return i < 0 || i >= r.size() ? null : r.get(i);
    }

    private static String text(List<Object> r, int i) {
        Object v = cell(r, i);
        if (v == null) return null;
        String s = v instanceof Double d && d == Math.floor(d) ? String.valueOf(d.longValue()) : v.toString().trim();
        return s.isBlank() ? null : s;
    }

    private static Integer intOrNull(Object v) {
        if (v instanceof Number n) return n.intValue();
        try {
            return v == null ? null : (int) Double.parseDouble(v.toString().trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    // ------------------------------------------------------------------ io

    private static List<List<Object>> readExcel(InputStream in) throws IOException {
        List<List<Object>> out = new ArrayList<>();
        DataFormatter fmt = new DataFormatter();
        try (Workbook wb = WorkbookFactory.create(in)) {
            Sheet sheet = wb.getSheetAt(0);
            for (Row row : sheet) {
                List<Object> values = new ArrayList<>();
                for (int c = 0; c < Math.max(row.getLastCellNum(), 0); c++) {
                    Cell cell = row.getCell(c);
                    if (cell == null) {
                        values.add(null);
                    } else if (cell.getCellType() == CellType.NUMERIC && DateUtil.isCellDateFormatted(cell)) {
                        values.add(cell.getLocalDateTimeCellValue().toLocalDate());
                    } else if (cell.getCellType() == CellType.NUMERIC) {
                        values.add(cell.getNumericCellValue());
                    } else {
                        values.add(fmt.formatCellValue(cell));
                    }
                }
                out.add(values);
            }
        }
        return out;
    }

    private static List<List<Object>> readCsv(InputStream in) throws IOException {
        String text = new String(in.readAllBytes(), StandardCharsets.UTF_8).replace("﻿", "");
        List<List<Object>> out = new ArrayList<>();
        for (String line : text.split("\\r?\\n")) {
            out.add(new ArrayList<>(List.of((Object[]) line.split(",", -1))));
        }
        return out;
    }

    /** An empty member-list template with the columns the check expects. */
    public byte[] template() {
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet s = wb.createSheet("الأعضاء");
            s.setRightToLeft(true);
            CellStyle bold = wb.createCellStyle();
            Font f = wb.createFont();
            f.setBold(true);
            bold.setFont(f);
            Row h = s.createRow(0);
            for (int i = 0; i < HEADERS.length; i++) {
                Cell c = h.createCell(i);
                c.setCellValue(HEADERS[i]);
                c.setCellStyle(bold);
                s.setColumnWidth(i, 18 * 256);
            }
            Object[][] example = {{"1001", "A", "موظف", "1985-04-12", "ذكر", "سعودي"},
                    {"1002", "A", "زوجة", "1988-09-30", "أنثى", "سعودي"},
                    {"1003", "A", "ابن", "2015-01-20", "ذكر", "سعودي"}};
            for (int r = 0; r < example.length; r++) {
                Row row = s.createRow(r + 1);
                for (int c = 0; c < example[r].length; c++) {
                    row.createCell(c).setCellValue(example[r][c].toString());
                }
            }
            wb.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }
}
