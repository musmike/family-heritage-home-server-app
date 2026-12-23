package com.musmike.familyheritage.media.service;

import com.musmike.familyheritage.media.dto.DetectedFaceDto;
import com.musmike.familyheritage.media.dto.FaceDetectionResponseDto;
import nu.pattern.OpenCV;
import org.opencv.core.Mat;
import org.opencv.core.MatOfByte;
import org.opencv.core.Size;
import org.opencv.imgcodecs.Imgcodecs;
import org.opencv.objdetect.FaceDetectorYN;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

@Service
public class MediaFaceDetectionService {
    private static final String MODEL_RESOURCE = "models/face_detection_yunet_2023mar.onnx";
    private static final int MAX_IMAGE_DIMENSION = 4096;
    private volatile Path extractedModelPath;

    public FaceDetectionResponseDto detect(MultipartFile imageFile) {
        if (imageFile == null || imageFile.isEmpty()) {
            throw new IllegalArgumentException("Wybierz zdjęcie do wykrywania twarzy.");
        }
        try {
            OpenCV.loadLocally();
            MatOfByte encoded = new MatOfByte(imageFile.getBytes());
            Mat image = Imgcodecs.imdecode(encoded, Imgcodecs.IMREAD_COLOR);
            encoded.release();
            if (image.empty()) {
                image.release();
                throw new IllegalArgumentException("Nie udało się odczytać obrazu.");
            }
            if (image.cols() > MAX_IMAGE_DIMENSION || image.rows() > MAX_IMAGE_DIMENSION) {
                double scale = (double) MAX_IMAGE_DIMENSION / Math.max(image.cols(), image.rows());
                Mat resized = new Mat();
                org.opencv.imgproc.Imgproc.resize(
                        image,
                        resized,
                        new Size(
                                Math.max(1, Math.round(image.cols() * scale)),
                                Math.max(1, Math.round(image.rows() * scale))
                        ),
                        0,
                        0,
                        org.opencv.imgproc.Imgproc.INTER_AREA
                );
                image.release();
                image = resized;
            }

            try {
                FaceDetectorYN detector = FaceDetectorYN.create(
                        getModelPath().toString(), "", new Size(320, 320), 0.6f, 0.3f, 5000
                );
                detector.setInputSize(new Size(image.cols(), image.rows()));
                Mat results = new Mat();
                try {
                    detector.detect(image, results);
                    List<DetectedFaceDto> faces = new ArrayList<>();
                    for (int row = 0; row < results.rows(); row++) {
                        double[] rawX = results.get(row, 0);
                        double[] rawY = results.get(row, 1);
                        double[] rawWidth = results.get(row, 2);
                        double[] rawHeight = results.get(row, 3);
                        if (rawX == null || rawY == null || rawWidth == null || rawHeight == null
                                || rawX.length == 0 || rawY.length == 0 || rawWidth.length == 0 || rawHeight.length == 0) {
                            continue;
                        }
                        double x = Math.max(0, rawX[0] / image.cols());
                        double y = Math.max(0, rawY[0] / image.rows());
                        double width = Math.min(1 - x, rawWidth[0] / image.cols());
                        double height = Math.min(1 - y, rawHeight[0] / image.rows());
                        if (width > 0 && height > 0) {
                            faces.add(new DetectedFaceDto(x, y, width, height));
                        }
                    }
                    return new FaceDetectionResponseDto(faces);
                } finally {
                    results.release();
                }
            } finally {
                image.release();
            }
        } catch (IllegalArgumentException exception) {
            throw exception;
        } catch (IOException exception) {
            throw new IllegalArgumentException("Nie udało się odczytać zdjęcia do wykrywania twarzy.", exception);
        } catch (RuntimeException exception) {
            throw new IllegalStateException("Nie udało się wykryć twarzy za pomocą OpenCV YuNet.", exception);
        }
    }

    private Path getModelPath() throws IOException {
        Path current = extractedModelPath;
        if (current != null) return current;
        synchronized (this) {
            if (extractedModelPath == null) {
                Path tempModel = Files.createTempFile("face_detection_yunet_", ".onnx");
                try (var input = new ClassPathResource(MODEL_RESOURCE).getInputStream()) {
                    Files.copy(input, tempModel, java.nio.file.StandardCopyOption.REPLACE_EXISTING);
                }
                tempModel.toFile().deleteOnExit();
                extractedModelPath = tempModel;
            }
            return extractedModelPath;
        }
    }
}
