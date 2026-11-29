package com.jarvis.retroarcade;
import java.io.*; import java.nio.file.*; import java.util.zip.*;
// Test de KartouchUnzip (lancé par tests/android-unzip.js si javac est installé).
public class UnzipTest {
  static byte[] zip(String[][] entries) throws IOException { ByteArrayOutputStream b=new ByteArrayOutputStream(); try(ZipOutputStream z=new ZipOutputStream(b)){ for(String[] e:entries){ z.putNextEntry(new ZipEntry(e[0])); if(e[1]!=null) z.write(e[1].getBytes()); z.closeEntry(); } } return b.toByteArray(); }
  static File fresh() throws IOException { return Files.createTempDirectory("uz").toFile(); }
  static int fail=0;
  static void ok(boolean c, String l){ System.out.println((c?"OK ":"FAIL ")+l); if(!c) fail++; }
  public static void main(String[] a) throws Exception {
    File d=fresh(); int n=KartouchUnzip.extract(new ByteArrayInputStream(zip(new String[][]{{"Pokemon (FR)/",""},{"Pokemon (FR)/Pokemon Emeraude.gba","ROMDATA"},{"__MACOSX/._x.gba","junk"},{".DS_Store","x"},{"lisez-moi.txt","hello"}})), d);
    ok(n==1 && new String(Files.readAllBytes(new File(d,"Pokemon Emeraude.gba").toPath())).equals("ROMDATA") && !new File(d,".DS_Store").exists() && !new File(d,"._x.gba").exists(), "extraction (dossiers aplatis, fichiers caches ignores)");
    File parent=fresh(); File d2=new File(parent,"in"); d2.mkdirs();
    KartouchUnzip.extract(new ByteArrayInputStream(zip(new String[][]{{"../../evil.sh","boom"},{"..\\..\\evil2.sh","boom"},{"game.nes","NES"}})), d2);
    ok(!new File(parent,"evil.sh").exists() && !new File(parent,"evil2.sh").exists() && new File(d2,"game.nes").exists(), "archive piegee (../) : rien hors du dossier");
    boolean big=false; try{ KartouchUnzip.extract(new ByteArrayInputStream(zip(new String[][]{{"big.bin","0123456789"}})), fresh(), 5); }catch(IOException e){ big=e.getMessage().contains("trop grosse"); }
    ok(big, "limite de taille (bombe zip)");
    boolean bad=false; try{ KartouchUnzip.extract(new ByteArrayInputStream("pas un zip".getBytes()), fresh()); }catch(IOException e){ bad=e.getMessage().contains("vide ou illisible"); }
    ok(bad, "faux zip : message clair");
    { // V90 : progression + fichiers inutiles ignorés
      java.util.Random r = new java.util.Random(1); byte[] rom = new byte[3 << 20]; r.nextBytes(rom);
      ByteArrayOutputStream b = new ByteArrayOutputStream();
      try (ZipOutputStream z = new ZipOutputStream(b)) { z.putNextEntry(new ZipEntry("jeu.nds")); z.write(rom); z.closeEntry(); z.putNextEntry(new ZipEntry("lisez-moi.txt")); z.write("x".getBytes()); z.closeEntry(); z.putNextEntry(new ZipEntry("cover.jpg")); z.write("x".getBytes()); z.closeEntry(); }
      final long[] seen = { 0, 0 }; File d3 = fresh();
      int n3 = KartouchUnzip.extract(new ByteArrayInputStream(b.toByteArray()), d3, rd -> { seen[0]++; seen[1] = rd; });
      ok(n3 == 1 && new File(d3, "jeu.nds").length() == rom.length && !new File(d3, "lisez-moi.txt").exists() && seen[0] >= 2 && seen[1] > 0, "progression + fichiers inutiles ignores (n=" + n3 + ", ticks=" + seen[0] + ")");
    }
    System.exit(fail);
  }
}
