// Run with the Android build JDK. Originals stay untouched in assets/.
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.File;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.IIOImage;

class AndroidArt {
    static void writeTo(BufferedImage image, File target, float quality) throws Exception {
        var writer = ImageIO.getImageWritersByFormatName("jpeg").next();
        var options = writer.getDefaultWriteParam();
        options.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
        options.setCompressionQuality(quality);
        target.getParentFile().mkdirs();
        try (var out = ImageIO.createImageOutputStream(target)) {
            writer.setOutput(out);
            writer.write(null, new IIOImage(image, null, null), options);
        } finally {
            writer.dispose();
        }
    }

    static void write(BufferedImage image, String name) throws Exception {
        writeTo(image, new File("dist/assets/" + name + ".jpg"), 0.80f);
    }

    static BufferedImage resize(BufferedImage src, int maxWidth) {
        if (src.getWidth() <= maxWidth) return src;
        int h = Math.round((float) src.getHeight() * maxWidth / src.getWidth());
        var dst = new BufferedImage(maxWidth, h, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = dst.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
        g.drawImage(src, 0, 0, maxWidth, h, null);
        g.dispose();
        return dst;
    }

    public static void main(String[] args) throws Exception {
        var coast = ImageIO.read(new File("assets/coast.jpg"));
        // Preserve the CSS 84% focal point for portrait cards up to 2:1.
        int width = 2 * coast.getHeight();
        int left = Math.round((coast.getWidth() - width) * .84f);
        writeTo(resize(coast.getSubimage(left, 0, width, coast.getHeight()), 1200),
                new File("dist/assets/coast-phone.jpg"), 0.80f);

        // Optimize Vite-emitted background images inside dist/app/ for mobile screens.
        File appCoast = new File("dist/app/coast.jpg");
        if (appCoast.exists()) {
            writeTo(resize(coast, 1280), appCoast, 0.80f);
        }
        File appStudy = new File("dist/app/study.jpg");
        if (appStudy.exists()) {
            var study = ImageIO.read(new File("assets/study.jpg"));
            writeTo(resize(study, 640), appStudy, 0.80f);
        }

        int lesson = 0;
        for (String name : new String[]{"n5-v3-01-09", "n5-v3-10-18", "n5-v3-19-27"}) {
            var sheet = ImageIO.read(new File("assets/" + name + ".jpg"));
            int size = sheet.getWidth() / 3;
            for (int i = 0; i < 9; i++)
                write(sheet.getSubimage(i % 3 * size, i / 3 * size, size, size), "cover-" + lesson++);
        }
        int n4Lesson = 0;
        for (String name : new String[]{"n4-v2-01-09", "n4-v2-10-18", "n4-v2-19-27"}) {
            File f = new File("assets/" + name + ".jpg");
            if (!f.exists()) continue;
            var sheet = ImageIO.read(f);
            int size = sheet.getWidth() / 3;
            for (int i = 0; i < 9; i++)
                write(sheet.getSubimage(i % 3 * size, i / 3 * size, size, size), "cover-s1-" + n4Lesson++);
        }
    }
}
