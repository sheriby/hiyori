// Run with the Android build JDK. Originals stay untouched in assets/.
import java.awt.image.BufferedImage;
import java.io.File;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.IIOImage;

class AndroidArt {
    static void write(BufferedImage image, String name) throws Exception {
        var writer = ImageIO.getImageWritersByFormatName("jpeg").next();
        var options = writer.getDefaultWriteParam();
        options.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
        options.setCompressionQuality(0.94f);
        try (var out = ImageIO.createImageOutputStream(new File("dist/assets/" + name + ".jpg"))) {
            writer.setOutput(out);
            writer.write(null, new IIOImage(image, null, null), options);
        } finally {
            writer.dispose();
        }
    }

    public static void main(String[] args) throws Exception {
        var coast = ImageIO.read(new File("assets/coast.jpg"));
        // Preserve the CSS 84% focal point for portrait cards up to 2:1.
        int width = 2 * coast.getHeight();
        int left = Math.round((coast.getWidth() - width) * .84f);
        write(coast.getSubimage(left, 0, width, coast.getHeight()), "coast-phone");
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
