package com.example.qarin.service;

import com.example.qarin.domain.BenefitSpec;
import com.example.qarin.domain.Rfq;
import com.example.qarin.domain.RfqClass;
import com.example.qarin.security.CurrentUser;
import com.example.qarin.web.ApiException;
import com.example.qarin.web.ClaimsController;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.List;

/**
 * Request files an insurer can download once it committed to price: the anonymised census, the claims
 * experience summary, and an offer template pre-filled with the classes, relations and requested benefits.
 */
@Service
public class InsurerFilesService {
    public record FileOut(String name, byte[] bytes) {
    }

    private static final String[] RELATIONS = {"موظف", "زوج / زوجة", "ابن / ابنة", "والدان"};

    private final QuoteService quotes;

    public InsurerFilesService(QuoteService quotes) {
        this.quotes = quotes;
    }

    @Transactional(readOnly = true)
    public FileOut file(CurrentUser me, Long rfqId, String kind) {
        Long insurerId = QuoteService.requireInsurer(me);
        Rfq r = quotes.visibleRfq(rfqId, insurerId);
        if (!Boolean.TRUE.equals(Mappers.rfqForInsurer(r, insurerId).pricingStarted())) {
            throw ApiException.forbidden();
        }
        return switch (kind) {
            case "census" -> new FileOut("بيانات_الموظفين_" + r.getReference() + ".xlsx", census(r));
            case "claims" -> new FileOut("تقرير_المطالبات_" + r.getReference() + ".xlsx", claims(r));
            case "template" -> new FileOut("قالب_عرض_السعر_" + r.getReference() + ".xlsx", template(r));
            default -> throw ApiException.notFound("الملف");
        };
    }

    private static int[] counts(RfqClass c) {
        return new int[]{c.getEmployees(), c.getSpouses(), c.getChildren(), c.getSeniors()};
    }

    private byte[] census(Rfq r) {
        return book((wb, bold) -> {
            Sheet s = sheet(wb, "توزيع المؤمن عليهم");
            header(s, bold, 0, "رقم الطلب", r.getReference());
            header(s, bold, 2, "الفئة", RELATIONS[0], RELATIONS[1], RELATIONS[2], RELATIONS[3], "الإجمالي");
            int i = 3;
            for (RfqClass c : r.getClasses()) {
                Row row = s.createRow(i++);
                row.createCell(0).setCellValue(c.getName());
                int[] n = counts(c);
                for (int k = 0; k < 4; k++) row.createCell(k + 1).setCellValue(n[k]);
                row.createCell(5).setCellValue(c.totalMembers());
            }
            if (r.getCensusReview() != null) {
                Sheet notes = sheet(wb, "ملاحظات فحص الملف");
                header(notes, bold, 0, "ملاحظات على ملف الموظفين أقرّها العميل أو اعترض عليها");
                int j = 1;
                for (String line : r.getCensusReview().split("\n")) notes.createRow(j++).createCell(0).setCellValue(line);
                notes.setColumnWidth(0, 120 * 256);
            }
        });
    }

    private byte[] claims(Rfq r) {
        ClaimsController.ClaimsSummary c = ClaimsController.demo(r.getClaimsFileName(), r.getClaimsFrom(), r.getClaimsTo(), r.getPolicyStart(), Mappers.members(r));
        return book((wb, bold) -> {
            Sheet s = sheet(wb, "تجربة المطالبات");
            header(s, bold, 0, "رقم الطلب", r.getReference());
            header(s, bold, 1, "فترة التقرير", c.from() + " – " + c.to() + " (" + c.months() + " شهرًا)");
            header(s, bold, 3, "السنة", "القسط (ر.س)", "المطالبات المدفوعة (ر.س)", "نسبة الخسارة");
            int i = 4;
            for (ClaimsController.ClaimsYear y : c.years()) {
                Row row = s.createRow(i++);
                row.createCell(0).setCellValue(y.label());
                row.createCell(1).setCellValue(y.premium());
                row.createCell(2).setCellValue(y.claimsPaid());
                row.createCell(3).setCellValue(y.lossRatioPercent() + "%");
            }
        });
    }

    private byte[] template(Rfq r) {
        return book((wb, bold) -> {
            Sheet s = sheet(wb, "عرض السعر");
            header(s, bold, 0, "رقم الطلب", r.getReference());
            header(s, bold, 1, "نسخة الطلب", String.valueOf(r.getRevision()));
            header(s, bold, 2, "صلاحية العرض حتى", "");
            header(s, bold, 4, "الفئة", "العلاقة", "العدد", "القسط للفرد (ر.س)", "الإجمالي (ر.س)");
            int i = 5;
            for (RfqClass c : r.getClasses()) {
                int[] n = counts(c);
                for (int k = 0; k < 4; k++) {
                    if (n[k] == 0) continue;
                    Row row = s.createRow(i);
                    row.createCell(0).setCellValue(c.getName());
                    row.createCell(1).setCellValue(RELATIONS[k]);
                    row.createCell(2).setCellValue(n[k]);
                    row.createCell(4).setCellFormula("C" + (i + 1) + "*D" + (i + 1));
                    i++;
                }
            }
            Row total = s.createRow(i);
            total.createCell(0).setCellValue("الإجمالي قبل الضريبة");
            total.getCell(0).setCellStyle(bold);
            total.createCell(4).setCellFormula("SUM(E6:E" + i + ")");

            Sheet b = sheet(wb, "المنافع المطلوبة");
            List<RfqClass> cls = r.getClasses();
            String[] head = new String[cls.size() + 1];
            head[0] = "المنفعة";
            for (int k = 0; k < cls.size(); k++) head[k + 1] = cls.get(k).getName();
            header(b, bold, 0, head);
            String[] labels = {"الحد السنوي (ر.س)", "نوع الغرفة", "نسبة التحمل", "سقف التحمل للزيارة (ر.س)", "الولادة (ر.س)", "الأسنان (ر.س)", "النظارات (ر.س)"};
            for (int row = 0; row < labels.length; row++) {
                Row x = b.createRow(row + 1);
                x.createCell(0).setCellValue(labels[row]);
                for (int k = 0; k < cls.size(); k++) x.createCell(k + 1).setCellValue(benefit(cls.get(k).getBenefits(), row));
            }
        });
    }

    private static String benefit(BenefitSpec b, int row) {
        if (b == null) return "";
        return switch (row) {
            case 0 -> str(b.getAnnualLimit());
            case 1 -> b.getRoomType() == null ? "" : b.getRoomType().getLabelAr();
            case 2 -> (b.getOpCopayPercent() == null ? 0 : b.getOpCopayPercent()) + "%";
            case 3 -> b.getOpCopayPercent() == null || b.getOpCopayPercent() == 0 ? "بدون" : str(b.getOpCopayCap());
            case 4 -> str(b.getMaternityLimit());
            case 5 -> str(b.getDentalLimit());
            default -> str(b.getOpticalLimit());
        };
    }

    private static String str(Integer v) {
        return v == null ? "" : String.format("%,d", v);
    }

    private interface Filler {
        void fill(XSSFWorkbook wb, CellStyle bold);
    }

    private static byte[] book(Filler f) {
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            CellStyle bold = wb.createCellStyle();
            Font font = wb.createFont();
            font.setBold(true);
            bold.setFont(font);
            f.fill(wb, bold);
            wb.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    private static Sheet sheet(XSSFWorkbook wb, String name) {
        Sheet s = wb.createSheet(name);
        s.setRightToLeft(true);
        for (int i = 0; i < 8; i++) s.setColumnWidth(i, 22 * 256);
        return s;
    }

    private static void header(Sheet s, CellStyle bold, int rowIndex, String... values) {
        Row row = s.getRow(rowIndex) != null ? s.getRow(rowIndex) : s.createRow(rowIndex);
        for (int i = 0; i < values.length; i++) {
            row.createCell(i).setCellValue(values[i]);
            if (i == 0 || rowIndex > 2) row.getCell(i).setCellStyle(bold);
        }
    }
}
