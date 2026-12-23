DRISHTI AI     /     Class 9 motion     /     10 graphs, 50 simulated views

Use images/ for the extraction test. Pass the JPEG bytes alone to the model.
Each folder contains five synthetic camera views of one underlying plot.
These are digital renderings with simulated lighting, perspective, blur and noise.
No physical phone or camera was used. Rotation is clockwise in degrees.
Each JPEG is 1800 x 1350 or 1350 x 1800. The filenames give the graph and view.

SOURCES
G01 to G03   NCERT Science, Class IX, Motion, Rationalised 2023-24.
             Crops of figures 7.3, 7.4 and 7.10 on pages 78, 79 and 85.
             NCERT retains rights to the printed figures. Source chapter copy
https://infinitylearn.com/surge/wp-content/uploads/securepdfs/2023/06/class-9-Science-Chapter-7-%E2%80%93-Motion.pdf
G04 to G07   Newly plotted from Tables 7.4 and 7.5 on pages 80 and 81.
             Subtract 08:00 to get elapsed minutes. Feroz has no observation
             at 08:25. G07 combines the two paths in G05 and G06.
G08 to G10   Original examples of two stops, changing speed and a stationary object.

EVALUATION
manifest.csv lists each view, source, angle, expected action and hash.
reference.json gives [time, distance] pairs in the specified units.
null means no exact reference coordinates. A missing sample is never zero.
For each graph check the action, number of series and axis units first.
  extract   G04, G05, G06, G08, G09, G10. Compare the ordered marker positions,
            bounds and flat intervals. Teacher review still precedes publication.
            A stop is a maximal interval with unchanged cumulative distance.
            Equivalent linear interpolation can omit collinear points if testing
            geometry. Retain them if testing marker recovery.
  review    G01. A single line with dotted construction guides and symbolic
            annotations. Check the numerical scale with a teacher.
  reject    G02 is curved. G03 and G07 contain multiple lines. The initial
            single-path MVP should flag these for unsupported input.
            G02 samples are provided for later curve support.
These are suggested actions for Drishti's first prototype, not NCERT classifications.

Test the diffuse view first. Then compare the other four results with the same
reference. Report success by graph and by view. Keep all views of a graph together
in evaluation splits, and keep G05, G06 and G07 together because they share data.
Use the 50 views for robustness checks. Real camera testing is a separate step.
